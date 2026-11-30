import { messageService } from '@services'
import { useCampaignContext } from './campaignContext'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { createDiceMessage, rollDice, rollSeparateDice } from '@utils/diceRoller'
import { MessageType } from '@enums'
import { enqueueSnackbar } from 'notistack'
import { chatContext, chatMessagesContext } from './chatContext'
import { useMediaQuery, type Theme } from '@mui/material'
import type { TempMessage } from '@models/types/session'
import type { Message } from '@models'
import { withRollPrivacy } from '@utils/chatMessages'

export function ChatProvider({ children }: { children: React.ReactNode }) {
    // Aberto por padrão só quando cabe ao lado do conteúdo (lg+); abaixo disso ele cobre a página
    const startsOpen = useMediaQuery((theme: Theme) => theme.breakpoints.up('lg'))
    const { campaign } = useCampaignContext()
    const { data: session } = useSession()
    const [ isChatOpen, setIsChatOpen ] = useState(startsOpen)
    const [ messages, setMessages ] = useState<TempMessage[]>([])

    const campaignCode = campaign.campaignCode

    // "Rolar em privado" do mestre, lembrado neste navegador por campanha
    const isGM = !!session?.user?.id && !!campaign.admin?.includes(session.user.id)
    const storageKey = `gm-private-rolls:${campaign.id}`
    const [ storedPrivateRolls, setStoredPrivateRolls ] = useState(false)
    const privateRolls = isGM && storedPrivateRolls
    // Lido por referência: um botão que guardou um `sendMessage` antigo nunca manda em público depois de a chave ser ligada
    const privateRollsRef = useRef(privateRolls)
    privateRollsRef.current = privateRolls

    useEffect(() => {
        try {
            setStoredPrivateRolls(window.localStorage.getItem(storageKey) === '1')
        } catch {
            setStoredPrivateRolls(false)
        }
    }, [ storageKey ])

    const setPrivateRolls = useCallback((on: boolean) => {
        setStoredPrivateRolls(on)
        try {
            window.localStorage.setItem(storageKey, on ? '1' : '0')
        } catch {
            // sem armazenamento: a escolha vale só até recarregar
        }
    }, [ storageKey ])

    const sendMessage = useCallback(async (newMessage: Message, scrollToBottom: () => void = () => {}) => {
        // Ponto único por onde passa tudo o que o navegador manda ao chat: a privacidade se decide aqui
        const messageWithTimestamp = {
            ...withRollPrivacy(newMessage, privateRollsRef.current),
            timestamp: new Date().toISOString(),
            tempId: Date.now().toString(),
            isPending: true
        }

        setMessages(prev => [ ...prev, messageWithTimestamp ])
        setTimeout(scrollToBottom, 100)

        try {
            const response = await messageService.sendMessage(campaignCode, messageWithTimestamp)

            if (!response) {
                console.error('Erro ao enviar mensagem')
                setMessages(prev => prev.filter(m => m.tempId !== messageWithTimestamp.tempId))
                return false
            }

            // Atualiza a mensagem para não pendente
            setMessages(prev =>
                prev.map(m => (m.tempId === messageWithTimestamp.tempId ? { ...m, isPending: false } : m))
            )

            return true
        } catch (error) {
            console.error('Erro ao enviar mensagem:', error)
            setMessages(prev => prev.filter(m => m.tempId !== messageWithTimestamp.tempId))
            return false
        }
    }, [ campaignCode ])

    const handleSendMessage = useCallback(async (textOrMessage: string | Message, type?: MessageType) => {
        if (!textOrMessage) return

        let success = true

        // Se for uma mensagem completa, envia diretamente
        if (typeof textOrMessage === 'object') {
            success = await sendMessage(textOrMessage)
            if (!success) {
                enqueueSnackbar('Erro ao enviar mensagem', { variant: 'error' })
            }
            return
        }

        // Se for uma string, processa normalmente
        const text = textOrMessage.trim()
        if (!text) return

        const user = {
            id: session?.user?.id ?? '',
            name: session?.user?.name ?? '',
            image: session?.user?.image ?? ''
        }

        if (text.startsWith('#')) {
            const separateResults = rollSeparateDice(text, user)
            if (separateResults) {
                for (const diceMessage of separateResults) {
                    success = await sendMessage({
                        ...diceMessage,
                        type: type ?? MessageType.ROLL
                    })

                    if (!success) break
                }
            }
        } else {
            const diceResult = rollDice(text)
            if (diceResult) {
                const diceMessage = createDiceMessage(diceResult, user)
                if (diceMessage) {
                    success = await sendMessage({
                        ...diceMessage,
                        type: type ?? MessageType.ROLL
                    })
                }
            } else {
                success = await sendMessage({
                    text,
                    type: type ?? MessageType.TEXT,
                    by: user
                })
            }
        }

        if (!success) {
            enqueueSnackbar('Erro ao enviar mensagem', { variant: 'error' })
        }
    }, [ sendMessage, session?.user?.id, session?.user?.name, session?.user?.image ])

    // Ações estáveis num contexto; mensagens (voláteis) noutro — consumidores
    // que só enviam mensagens/alternam o chat não re-renderizam a cada mensagem.
    const actionsValue = useMemo(() => ({
        isChatOpen,
        setIsChatOpen,
        sendMessage,
        handleSendMessage,
        privateRolls,
        setPrivateRolls
    }), [ isChatOpen, sendMessage, handleSendMessage, privateRolls, setPrivateRolls ])

    const messagesValue = useMemo(() => ({
        messages,
        setMessages
    }), [ messages ])

    return (
        <chatContext.Provider value={actionsValue}>
            <chatMessagesContext.Provider value={messagesValue}>
                {children}
            </chatMessagesContext.Provider>
        </chatContext.Provider>
    )
}
