import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsNumber, IsObject, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Attributes } from './Attributes';
import { Expertises } from './Expertises';
import { Inventory } from './Inventory';
import { Modificators } from './Modificators';
import { Points } from './Points';
import { Stats } from './Stats';
import { Dice } from './Dice';
import type { ClassNames, Element, FinancialCondition, Gender, LineageNames } from './types/string';
import type { Subclass } from './Subclass';
import { Passive } from './Passive';
import type { Effect } from '@features/pipelines/types/effects';

export class BaseCharsheet {
    @IsString() id: string;
    @IsString() playerName: string;
    @IsString() userId: string;
    @IsString() @MaxLength(50) name: string;
    @IsString() class: ClassNames;
    @IsString() race: string;
    @IsString() lineage: LineageNames;
    @IsString() anotacoes: string = '';
    @IsString() elementalMastery: Element = '' as unknown as Element;
    @IsString() subclass: Subclass['name'];
    @IsString() createdAt: string = new Date().toISOString();

    @IsNumber() age: number;
    @IsNumber() ORMLevel: number = 0;
    @IsNumber() displacement: number = 9;
    @IsNumber() spellSpace: number = 0;
    /**
     * BÔNUS ao limite de MP por turno (perks/mestre). O limite em si não é salvo: é
     * calculado por `getMpLimit` (utils/mpLimit.ts) como ⌈(Nível + Foco) × peso da classe⌉ + ORM + este bônus.
     */
    @IsNumber() mpLimit: number = 0;
    @IsNumber() overall: number = 0;
    @IsNumber() level: number = 0;

    /**
     * Modo da ficha. Pode ser 'Apocalypse', 'Classic', ou o nome de um sistema customizado.
     */
    @IsString() mode: string = 'Classic';
    
    /**
     * ID do sistema de RPG customizado usado nesta ficha.
     * Se não definido, usa o sistema padrão Magitech.
     */
    @IsString()
    @IsOptional()
        systemId?: string;

    /** LEGADO: estágio que a ficha usava em cada magia antes da regra de desbloqueio. Não é mais gravado; só vale como liberado em ficha sem `spellUnlocked` (ver `utils/spellStages.ts`) */
    @IsOptional()
    @IsObject()
        spellStages?: Record<string, number> = {};

    /**
     * Usos **por dia** das habilidades de classe e subclasse ativadas (ver `utils/combat/passives/abilities.ts`), por chave de armazenamento (`class-cura-interior`).
     * Só o servidor grava (a rota do combate soma, o mestre renova no descanso); o jogador não edita por aqui.
     */
    @IsOptional()
    @IsObject()
        abilityUses?: Record<string, number>;

    /**
     * A magia que o jogador **fixou** com a Fixação Mágica (ver `utils/combat/passives/casting.ts`): o id da magia e o nome (o mestre reconhece o ataque pelo nome). Sem a habilidade
     * na ficha o campo não vale nada. O jogador escolhe no painel de conjuração da campanha.
     */
    @IsOptional()
    @IsObject()
        fixedSpell?: { key: string; name: string };

    /** Estágio liberado até agora em cada magia, por id: dele e dos anteriores se pode conjurar (ver `utils/spellStages.ts`) */
    @IsOptional()
    @IsObject()
        spellUnlocked?: Record<string, number> = {};

    @IsEnum([ 'Masculino', 'Feminino', 'Não-binário', 'Outro', 'Não definido' ]) gender: Gender;
    @IsEnum([ 'Miserável', 'Pobre', 'Estável', 'Rico' ]) financialCondition: FinancialCondition;
    
    @IsArray() status: string[] = [];
    
    @ValidateNested({ each: true })
    @Type(() => Dice)
    @IsArray() 
        dices: Dice[] = [];

    @ValidateNested()
    @Type(() => Expertises) 
        expertises: Expertises;

    @ValidateNested({ each: true })
    @Type(() => Inventory)
        inventory: Inventory;

    @ValidateNested()
    @Type(() => Attributes)
        attributes: Attributes;

    @ValidateNested({ each: true })
    @Type(() => Passive)
    @IsArray() 
        passives: Passive[] = [];

    @ValidateNested()
    @Type(() => Stats)
        stats: Stats;

    @ValidateNested()
    @Type(() => Modificators)
        mods: Modificators;
    
    @ValidateNested()
    @Type(() => Points)
        points: Points;
    
    @IsArray()
    @IsOptional()
        effects: Effect[] = [];

    @IsObject() capacity: {
        cargo: number;
        max: number;
        /** Acerto manual do mestre sobre a soma dos itens (`utils/cargo.ts`) */
        adjust?: number;
    } = {
            cargo: 0,
            max: 0
        };

    @IsObject() ammoCounter: {
        current: number;
        max: number;
    } = {
            current: 0,
            max: 0
        };

    @IsArray()
    @IsOptional()
    @IsObject({ each: true })
        session?: Array<{
            campaignCode: string;
            perks?: Array<{
                id: string;
                rarity: string;
                name: string;
                description: string;
                perkType: string;
            }>;
        }>;

    /**
     * Recursos customizados definidos pelo sistema de RPG.
     * Chave = key do CustomResource no RPGSystem.
     * Valor = valor atual do recurso.
     * Ex: { bateria: 85, o2: 60, estresse: 3 }
     */
    @IsOptional()
    @IsObject()
        customResources?: Record<string, number> = {};

    /**
     * Máximo PESSOAL de cada recurso customizado (cresce com level-up,
     * ex: Estresse Máx 10 → 12 no Cosmos RPG). Ausente = usa o max
     * da definição do recurso no sistema.
     */
    @IsOptional()
    @IsObject()
        customResourceMaxes?: Record<string, number> = {};

    /**
     * Profissão/ocupação escolhida em sistemas customizados.
     * (No Magitech modo Apocalypse, profissão usa o campo lineage.)
     */
    @IsString()
    @IsOptional()
        occupation?: string;

    /**
     * Valores dos campos iniciais customizados do sistema (ex: Altura, Peso).
     * Chave = key do customInitialField no RPGSystem.
     */
    @IsOptional()
    @IsObject()
        customFields?: Record<string, string | number | boolean> = {};

    constructor(charsheet?: Partial<BaseCharsheet>) {
        Object.assign(this, charsheet)
    }
}