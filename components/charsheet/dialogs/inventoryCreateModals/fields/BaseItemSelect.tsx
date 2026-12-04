import { Delete } from '@mui/icons-material';
import { Autocomplete, IconButton, TextField } from '@mui/material';
import { type ReactElement, memo, useMemo, useState } from 'react';
import { WarningModal } from '@layout';
import { type BaseOptionGroup, type FlatBaseOption, filterBaseOptions, flattenBaseOptions } from '@utils/baseItemOptions';

interface BaseItemSelectProps {
    label: string;
    groups: Array<BaseOptionGroup | false>;
    /** Item escolhido; `id` só vem nos personalizados da campanha */
    onChange: (value: string, id?: string) => void;
    onDelete?: (id: string) => Promise<void>;
}

const NONE = 'Nenhum';

/** Campo "base" dos modais de inventário: lista agrupada com busca por nome */
const BaseItemSelect = memo(({ label, groups, onChange, onDelete }: BaseItemSelectProps): ReactElement => {
    const options = useMemo(() => flattenBaseOptions(groups), [ groups ]);
    const [ selectedKey, setSelectedKey ] = useState('');
    const [ toDelete, setToDelete ] = useState<FlatBaseOption | null>(null);
    const selected = options.find(option => option.key === selectedKey)
        ?? options.find(option => option.value === NONE)!;

    return (
        <>
            <Autocomplete
                fullWidth
                disableClearable
                autoHighlight
                blurOnSelect='touch'
                options={options}
                value={selected}
                groupBy={option => option.group}
                getOptionLabel={option => option.label}
                isOptionEqualToValue={(option, value) => option.key === value.key}
                filterOptions={(list, state) => filterBaseOptions(list, state.inputValue)}
                noOptionsText='Nada encontrado'
                openText='Abrir'
                closeText='Fechar'
                onChange={(_, option) => {
                    setSelectedKey(option.key);
                    onChange(option.value, option.id);
                }}
                renderOption={(props, option) => (
                    <li {...props} key={option.key} style={{ justifyContent: 'space-between' }}>
                        {option.label}
                        {option.isDeleteEnabled && (
                            <IconButton
                                size='small'
                                aria-label={`Excluir ${option.label}`}
                                sx={{ color: 'error.main', ml: 1 }}
                                onClick={event => {
                                    // sem isto o clique escolheria o item além de pedir a exclusão
                                    event.stopPropagation();
                                    setToDelete(option);
                                }}
                            >
                                <Delete fontSize='small' />
                            </IconButton>
                        )}
                    </li>
                )}
                renderInput={params => <TextField {...params} label={label} placeholder='Buscar...' />}
            />
            <WarningModal
                open={toDelete !== null}
                onClose={() => setToDelete(null)}
                onConfirm={() => {
                    const id = toDelete?.id ?? '';
                    setToDelete(null);
                    void onDelete?.(id);
                }}
                title='Excluir item'
                text={`Tem certeza que deseja excluir "${toDelete?.label ?? ''}"?`}
                confirmButtonLabel='Excluir'
                cancelButtonLabel='Cancelar'
            />
        </>
    );
});

BaseItemSelect.displayName = 'BaseItemSelect';

export default BaseItemSelect;
