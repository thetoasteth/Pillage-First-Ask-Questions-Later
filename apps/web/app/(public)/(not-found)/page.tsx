import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import { PageContents } from 'app/components/page-contents';
import { Text } from 'app/components/text';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from 'app/components/ui/breadcrumb';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';

const NotFoundPage = () => {
  const { t } = useTranslation('public');
  const { pathname } = useLocation();

  const title = t('{{title}} | Pillage First!', { title: 'Page not found' });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="The requested Pillage First! page could not be found. Return home, create a new game world or continue one of your saved worlds."
        pathname={pathname}
      />
      <div className="flex flex-col gap-4 max-w-3xl px-2 lg:px-0 mx-auto">
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink to="/">{t('Home')}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>{t('Not found')}</BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <main className="flex flex-col gap-4">
          <Text as="h1">{t('Page not found')}</Text>
          <Text>
            {t("Sorry — we couldn't find the page you're looking for.")}
          </Text>
          <Text>
            {t(
              'This may be due to a mistyped address, a removed page, or an outdated link.',
            )}
          </Text>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <Link
                to="/game-worlds/create"
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('Create new game world')}
              </Link>

              <Link
                to="/game-worlds"
                className={buttonVariants({ variant: 'outline' })}
              >
                {t('Your game worlds')}
              </Link>
            </div>
            <Link
              to="/"
              className={buttonVariants()}
            >
              {t('Return to homepage')}
            </Link>
          </div>
        </main>
      </div>
    </PageContents>
  );
};

export default NotFoundPage;
