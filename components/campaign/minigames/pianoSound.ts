/** O som do piano, sintetizado no navegador (WebAudio, sem arquivos) */

const FREQUENCIES = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25]

let context: AudioContext | null = null

/** Chame dentro de um clique: o navegador só libera o som depois de um gesto de quem usa */
export function unlockAudio(): AudioContext | null {
    try {
        context ??= new AudioContext()
        void context.resume()
    } catch {
        // sem áudio: as teclas continuam acendendo
    }
    return context
}

export function playNote(note: number): void {
    const audio = unlockAudio()
    const frequency = FREQUENCIES[note]
    if (!audio || !frequency) return
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'triangle'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.25, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.4)
    oscillator.connect(gain).connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.4)
}
