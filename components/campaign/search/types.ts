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
    run: () => void
}
