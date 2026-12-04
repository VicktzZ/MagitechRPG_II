import { FormControl, FormHelperText, InputLabel, ListSubheader, MenuItem, Select, type SelectProps } from '@mui/material';
import { type ReactElement, memo, useMemo } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { type FieldError, type UseFormRegisterReturn } from 'react-hook-form';

type Option = { value: string, label: string };

interface FormSelectProps extends Omit<SelectProps, 'error'> {
    registration?: UseFormRegisterReturn;
    error?: FieldError;
    label: string;
    options: Option[] | OptionGroup[];
    hasGroups?: boolean;
}

interface OptionGroup {
    header: string;
    options: Option[];
}

const ITEM_HEIGHT = 48;
const ITEM_PADDING_TOP = 8;
const menuProps = {
    PaperProps: { style: { maxHeight: ITEM_HEIGHT * 4.5 + ITEM_PADDING_TOP, width: 250 } },
    disableAutoFocusItem: true
};

const renderOption = (option: Option): ReactElement => (
    <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>
);

const FormSelect = memo(({ 
    registration, 
    error, 
    label,
    options,
    sx,
    hasGroups = false,
    ...rest 
}: FormSelectProps): ReactElement => {
    const renderOptions = useMemo(() => {
        if (!hasGroups) return (options as Option[])?.map(renderOption);
        return (options as OptionGroup[]).map((group) => [
            <ListSubheader key={group?.header}>{group?.header}</ListSubheader>,
            ...(group?.options?.map(renderOption) || [])
        ]);
    }, [ options, hasGroups ]);

    const { control } = useFormContext();
    const fieldName = registration?.name ?? (rest as any)?.name;
    const labelId = `${fieldName}-label`;

    return (
        <FormControl sx={sx}>
            <InputLabel 
                sx={{ color: error ? 'error.main' : '' }}
                id={labelId}
            >
                {label}
            </InputLabel>
            <Controller
                name={fieldName}
                control={control}
                render={({ field }) => (
                    <Select
                        labelId={labelId}
                        id={fieldName}
                        label={label}
                        {...field}
                        {...rest}
                        MenuProps={menuProps}
                    >
                        {renderOptions}
                    </Select>
                )}
            />
            {error && (
                <FormHelperText sx={{ color: 'error.main' }}>
                    {error.message?.toString()}
                </FormHelperText>
            )}
        </FormControl>
    );
});

FormSelect.displayName = 'FormSelect';

export default FormSelect;
