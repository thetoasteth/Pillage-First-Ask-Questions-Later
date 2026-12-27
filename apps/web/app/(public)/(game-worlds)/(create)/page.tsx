import { clsx } from 'clsx';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { CreateNewGameWorldForm } from 'app/(public)/(game-worlds)/(create)/components/create-new-game-world-form';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import {
  ValleyBrand,
  valleyLinkClassName,
} from 'app/(public)/components/valley-brand';
import { PageContents } from 'app/components/page-contents';

const CreateNewGameWorldPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();

  const title = t('{{title}} | Pillage First!', {
    title: 'Create a new game world',
  });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="Create a new, customized Pillage First! game world."
        pathname={pathname}
      />
      <div className="mx-auto max-w-314 px-5 pt-6.5 pb-14 text-base leading-snug">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <ValleyBrand />
          <nav aria-label="Main">
            <Link
              to="/game-worlds"
              className={clsx(
                valleyLinkClassName,
                'inline-block py-2.5 text-base font-semibold',
              )}
            >
              {t('Your game worlds')}
            </Link>
          </nav>
        </header>
        <main>
          <CreateNewGameWorldForm />
        </main>
      </div>
    </PageContents>
  );
};

export default CreateNewGameWorldPage;
