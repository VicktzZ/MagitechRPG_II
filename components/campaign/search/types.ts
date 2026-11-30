/** Um item da busca da campanha (Ctrl+K). Quem o declara é o componente montado que sabe executá-lo. */
export interface SearchCommand {
    /** Estável e único: "nav:magias" */
    id: string
    group: string
    title: string
    detail?: string
    /** Sinônimos que também acham o item */
    keywords?: string
    /** Aparece com a busca vazia */
    suggested?: boolean
    /** Aparece apagado e não pode ser escolhido; o motivo vai em `detail` */
    disabled?: boolean
    /** O que fazer ao escolher. Sem `run`, o comando tem um segundo passo */
    run?: () => void
    /** Segundo passo: perícias, "Rolar ou ver na ficha"... Só é montado ao escolher o item */
    children?: () => SearchCommand[]
}
