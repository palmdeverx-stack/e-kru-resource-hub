import { useTranslate } from 'src/locales';

import { Field } from 'src/components/hook-form';

export function AdScheduleFields() {
  const { t } = useTranslate('marketplace');

  return (
    <>
      {(['startsAt', 'endsAt'] as const).map((name) => (
        <Field.DateTimePicker
          key={name}
          name={name}
          label={t(`adSchedule.${name}`)}
          ampm={false}
          format="DD/MM/YYYY HH:mm"
          localeText={{
            todayButtonLabel: t('adSchedule.today'),
            cancelButtonLabel: t('adSchedule.cancel'),
            okButtonLabel: t('adSchedule.ok'),
            toolbarTitle: t('adSchedule.select'),
            previousMonth: t('adSchedule.previousMonth'),
            nextMonth: t('adSchedule.nextMonth'),
            openDatePickerDialogue: (date) =>
              [t('adSchedule.select'), date].filter(Boolean).join(' '),
          }}
          slotProps={{
            textField: { fullWidth: true },
            actionBar: { actions: ['today', 'cancel', 'accept'] },
          }}
        />
      ))}
    </>
  );
}
