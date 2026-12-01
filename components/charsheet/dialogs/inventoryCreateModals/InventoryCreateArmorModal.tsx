import { toastDefault } from '@constants';
import { armorKind } from '@constants/dataTypes';
import { Grid, useMediaQuery, useTheme } from '@mui/material';
import { type ReactElement, memo, useCallback, useMemo, useState } from 'react';
import { accessoryNames, armorBonusUpdate, equipArmor, findAccessory, unequipArmor, validateAccessories } from '@utils/accessories';
import { AccessoryElementField, accessoryOptions } from './accessoryFields';
import { useSnackbar } from 'notistack';
import { FormProvider, useForm } from 'react-hook-form';
import { type z } from 'zod';
import { FormMultiSelect, FormSelect, FormTextField } from './fields';
import InventoryCreateModalWrapper, { mapArrayToOptions } from './InventoryCreateModalWrapper';
import { zodResolver } from '@hookform/resolvers/zod';
import { armorSchema } from './validationSchemas';
import { useCharsheetForm } from '@contexts/CharsheetFormProvider';
import { sheetCargo } from '@utils/cargo';
import { v4 as uuidv4 } from 'uuid';
import { defaultArmors, defaultArmor } from '@constants/defaultArmors';
import type { Armor } from '@models';
import { useCampaignContext } from '@contexts';
import { campaignService } from '@services';

/**
 * Modal para criação de armaduras de inventário
 */
export const InventoryCreateArmorModal = memo(({
    action,
    disableDefaultCreate = false,
    onConfirm
}: { 
    action: () => void, 
    disableDefaultCreate?: boolean, 
    onConfirm?: (item: Armor) => void 
}): ReactElement => {
    const theme = useTheme();
    const matches = useMediaQuery(theme.breakpoints.down('md'));
    const { enqueueSnackbar } = useSnackbar();
    const charsheetForm = useCharsheetForm();
    const { campaign, isUserGM } = useCampaignContext();

    type ArmorFormFields = z.infer<typeof armorSchema>;

    const armorForm = useForm<ArmorFormFields>({
        mode: 'onChange',
        reValidateMode: 'onChange',
        defaultValues: defaultArmor,
        resolver: zodResolver(armorSchema)
    });

    const { register, formState: { errors } } = armorForm;
    
    // Memoizar as opções para os selects
    const armorKindOptions = useMemo(() => mapArrayToOptions([ ...armorKind, 'Total' ]), []);
    const armorCategOptions = useMemo(() => [
        { value: 'Leve', label: 'Leve' },
        { value: 'Pesada', label: 'Pesada' }
    ], []);
    
    const accessoriesOptions = useMemo(() => accessoryOptions('armor', {}), []);
    const [ accessoryElement, setAccessoryElement ] = useState('Fogo');

    /** A armadura com os acessórios aplicados; `null` (com aviso) se a combinação não vale */
    const equip = (data: any): any => {
        const names = accessoryNames(data.accessories);
        if (names.length === 0) return data;
        const error = validateAccessories('armor', names, data);
        if (error) {
            enqueueSnackbar(error, { variant: 'error' });
            return null;
        }
        const chosen = names.some(name => findAccessory('armor', name)?.combat === 'element-resistance');
        return equipArmor(data, names, chosen ? accessoryElement : undefined);
    };

    const create = useCallback((data: ArmorFormFields) => {
        const current = charsheetForm.getValues('inventory.armors') ?? [];
        // `id` próprio: é ele que identifica a armadura ao excluir (duas podem ter o mesmo nome)
        charsheetForm.setValue('inventory.armors', [ ...current, { ...data, id: uuidv4(), type: 'armor' } as Armor ], { shouldValidate: true, shouldDirty: true });
        
        // Recalcula capacity.cargo a partir do inventário inteiro (utils/cargo.ts)
        charsheetForm.setValue('capacity.cargo', sheetCargo({ inventory: charsheetForm.getValues('inventory'), capacity: charsheetForm.getValues('capacity') }), { shouldValidate: true, shouldDirty: true });
        
        // Bônus dos acessórios na ficha (AP, LP, MP, deslocamento, carga e perícias)
        for (const [ path, value ] of Object.entries(armorBonusUpdate(charsheetForm.getValues(), data, 1, { ap: true }))) {
            charsheetForm.setValue(path as any, value as any, { shouldValidate: true, shouldDirty: true });
        }

        enqueueSnackbar(`${data.name} criado com sucesso!`, toastDefault('itemCreated', 'success'));
        action();
    }, [ enqueueSnackbar, action, charsheetForm ]);

    const baseArmorsOptions = useMemo(() => [
        campaign.custom.items.armor.length > 0 && {
            header: 'Personalizados',
            options: mapArrayToOptions(
                campaign.custom.items.armor.map(item => ({ name: item.name, id: item.id, value: item.name })),
                isUserGM
            )
        },
        { header: 'Geral', options: [ { value: 'Nenhum', label: 'Nenhum' } ] },
        { header: 'Leve', options: mapArrayToOptions(defaultArmors.leve.map(item => item.name).sort()) },
        { header: 'Pesada', options: mapArrayToOptions(defaultArmors.pesada.map(item => item.name).sort()) }
    ], [ campaign.custom.items.armor ]);

    function setDefaultArmor(armorName: string) {
        const allArmors = Object.values(defaultArmors).flat();
        const armor = allArmors.find((a) => a.name === armorName);
        const campaignArmor = campaign.custom.items.armor?.find(item => item.name === armorName);
        const a = armor ?? campaignArmor;

        if (a) {
            // modelo que já veio com acessórios volta aos valores originais, para não somar duas vezes
            armorForm.reset(unequipArmor(a) as typeof a);
        } else if (armorName === 'Nenhum') {
            armorForm.reset(defaultArmor);
        }
    }

    return (
        <FormProvider {...armorForm}>
            <InventoryCreateModalWrapper
                action={(data: any) => {
                    const equipped = equip(data);
                    if (!equipped) return;
                    if (disableDefaultCreate) onConfirm?.(equipped);
                    else create(equipped);
                }}
                submitLabel='Adicionar Armadura'
                headerComponent={
                    <FormSelect
                        label="Armadura base"
                        options={baseArmorsOptions}
                        defaultValue='Nenhum'
                        onChange={(e) => setDefaultArmor(e.target.value as string)}
                        sx={{ minWidth: matches ? '100%' : '20%' }}
                        fullWidth
                        hasGroups
                        menuStyle={{ maxHeight: 8 }}
                        onDelete={async (id) => {
                            await campaignService.deleteCustomItem(campaign.id, 'armor', id);
                            enqueueSnackbar('Armadura removida com sucesso!', toastDefault('itemDeleted', 'success'));
                            action();
                        }}
                    />
                }
            >
                <Grid container display='flex' flexDirection={matches ? 'column' : 'row'} gap={2}>
                    <FormSelect
                        label='Tipo'
                        registration={register('kind')}
                        error={errors?.kind}
                        options={armorKindOptions}
                        sx={{ minWidth: '12%' }}
                    />
                    
                    <FormSelect
                        label='Categoria'
                        registration={register('categ')}
                        error={errors?.categ}
                        options={armorCategOptions}
                        sx={{ minWidth: '10%' }}
                    />
                    
                    <FormTextField 
                        label='Valor de AP' 
                        type='number' 
                        registration={register('value')}
                        error={errors?.value}
                    />
                    
                    <FormTextField
                        label='Penalidade de Deslocamento' 
                        type='number' 
                        registration={register('displacementPenalty')}
                        error={errors?.displacementPenalty}
                    />

                    <FormMultiSelect
                        label='Acessórios'
                        registration={register('accessories')}
                        error={errors?.accessories}
                        options={accessoriesOptions}
                        hasGroups={true}
                        sx={{ minWidth: '20%' }}
                    />
                    <AccessoryElementField target='armor' selected={armorForm.watch('accessories')} value={accessoryElement} onChange={setAccessoryElement} />
                </Grid>
            </InventoryCreateModalWrapper>
        </FormProvider>
    );
});

InventoryCreateArmorModal.displayName = 'InventoryCreateArmorModal';