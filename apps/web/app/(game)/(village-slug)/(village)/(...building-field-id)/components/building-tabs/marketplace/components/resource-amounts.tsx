import { useTranslation } from 'react-i18next';
import type { Resources } from '@pillage-first/types/models/resource';
import { Icon } from 'app/components/icon';
import { useIntl } from 'app/hooks/use-intl';
import { resourceTypes } from '../utils/resources';

type ResourceAmountsProps = {
  resources: Resources;
};

// Lists only the resources that have an amount.
export const ResourceAmounts = ({ resources }: ResourceAmountsProps) => {
  const { t } = useTranslation();
  const { formatNumber } = useIntl();

  return resourceTypes
    .filter((resource) => resources[resource] > 0)
    .map((resource) => (
      <span
        key={resource}
        className="flex items-center gap-1 font-medium"
      >
        <Icon
          type={resource}
          className="size-4"
        />
        <span className="sr-only">{t(`ICONS.${resource}`)}</span>
        {formatNumber(resources[resource])}
      </span>
    ));
};
