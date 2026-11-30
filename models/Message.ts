import { v4 as uuidv4 } from 'uuid';
import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class Message {
    @IsString() id: string = uuidv4();
    @IsString() text: string;
    @IsString() timestamp: string = new Date().toISOString();

    @IsString()
    @IsOptional() 
        type?: string;

    @IsBoolean()
    @IsOptional() 
        isHTML?: boolean;

    /** Rolagem privada do mestre: gravada em campaigns/{id}/gmMessages, que os jogadores não leem */
    @IsBoolean()
    @IsOptional()
        isPrivate?: boolean;
    
    @IsObject() by: {
        id: string;
        image: string;
        name: string;
        isBot?: boolean;
        isGM?: boolean;
    };

    constructor(message?: Partial<Message>) {
        Object.assign(this, message)
    }
}