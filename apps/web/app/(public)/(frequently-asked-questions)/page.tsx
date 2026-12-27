import { clsx } from 'clsx';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { LuChevronDown } from 'react-icons/lu';
import { Link, useLocation } from 'react-router';
import {
  type FaqQuestion,
  faqGroups,
} from 'app/(public)/(frequently-asked-questions)/questions';
import { CopySectionLinkButton } from 'app/(public)/components/copy-section-link-button';
import { PageMetadata } from 'app/(public)/components/page-metadata';
import {
  ValleyFooter,
  ValleyHeader,
  valleyButtonClassName,
  valleyContainerClassName,
  valleyLinkClassName,
} from 'app/(public)/components/valley-brand';
import { PageContents } from 'app/components/page-contents';

const answerClassName = clsx(
  'flex max-w-[64ch] flex-col gap-3.5 pr-4 pb-6',
  '[&_ol]:flex [&_ol]:list-decimal [&_ol]:flex-col [&_ol]:gap-2 [&_ol]:pl-6',
  '[&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-6 [&_li]:marker:text-primary',
  '[&_blockquote]:font-grenze [&_blockquote]:text-[28px] [&_blockquote]:leading-[1.25] [&_blockquote]:text-primary',
);

const Question = ({ answer, aliases, id, question }: FaqQuestion) => (
  <details
    id={id}
    className="group scroll-mt-6 border-t border-border"
  >
    <summary className="flex cursor-pointer list-none items-center justify-between gap-5 rounded-sm py-4.5 transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
      <h3 className="text-2xl leading-tight font-bold text-balance">
        {question}
      </h3>
      <LuChevronDown
        aria-hidden="true"
        className="size-6 shrink-0 text-primary transition-transform group-open:rotate-180 motion-reduce:transition-none"
      />
    </summary>
    {aliases?.map((alias) => (
      <span
        key={alias}
        id={alias}
      />
    ))}
    <div className={answerClassName}>
      {answer}
      <div className="-ml-1.5 text-muted-foreground">
        <CopySectionLinkButton
          sectionId={id}
          sectionType="question"
        />
      </div>
    </div>
  </details>
);

const FrequentlyAskedQuestionsPage = () => {
  const { t } = useTranslation('public');
  const { hash, key, pathname } = useLocation();
  const listRef = useRef<HTMLDivElement>(null);

  // A link to a question should land on its answer, not on a closed row.
  // biome-ignore lint/correctness/useExhaustiveDependencies: key changes when the same link is followed again.
  useEffect(() => {
    const target = hash ? document.getElementById(hash.slice(1)) : null;
    const question = target?.closest('details');

    if (question && listRef.current?.contains(question)) {
      question.open = true;
      question.scrollIntoView({ block: 'start' });
    }
  }, [hash, key]);

  const title = t('{{title}} | Pillage First!', {
    title: 'Frequently asked questions',
  });

  return (
    <PageContents>
      <PageMetadata
        title={title}
        description="Learn how to get started with Pillage First!, choose game world settings, play offline, back up your saves, and follow the project's development."
        pathname={pathname}
      />
      <div className="text-xl leading-[1.45]">
        <main>
          <div className="relative overflow-hidden">
            <img
              src="/villages/tavern-1920.webp"
              alt=""
              width={1920}
              height={582}
              fetchPriority="high"
              className="absolute inset-0 size-full object-cover object-[70%_50%]"
            />
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(23,35,27,.55)_0%,rgba(23,35,27,.7)_55%,#17231b_100%)] md:bg-[linear-gradient(180deg,rgba(23,35,27,0)_60%,#17231b_100%),linear-gradient(90deg,#17231b_12%,rgba(23,35,27,.75)_45%,rgba(23,35,27,.1)_85%)]" />
            <div className={clsx(valleyContainerClassName, 'relative')}>
              <ValleyHeader />
              <div className="max-w-170 pt-12 pb-16 md:pt-16 md:pb-24">
                <h1 className="font-grenze text-[52px] leading-[.95] font-semibold text-balance md:text-[84px]">
                  Frequently asked questions
                </h1>
                <p className="mt-5 max-w-120 text-[22px] text-pretty">
                  New here?{' '}
                  <Link
                    to="/getting-started"
                    className={valleyLinkClassName}
                  >
                    Getting started
                  </Link>{' '}
                  walks you through your first world.
                </p>
              </div>
            </div>
          </div>

          <div
            className={clsx(
              valleyContainerClassName,
              'grid gap-x-16 gap-y-10 pt-4 pb-24 lg:grid-cols-[240px_minmax(0,1fr)]',
            )}
          >
            <nav
              aria-label="Question groups"
              className="lg:sticky lg:top-8 lg:self-start"
            >
              <ul className="flex flex-wrap gap-x-6 gap-y-1 lg:flex-col lg:gap-y-2">
                {faqGroups.map(({ id, title: groupTitle }) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="inline-block rounded-sm py-1.5 font-bold transition-colors outline-none hover:text-primary focus-visible:outline-3 focus-visible:outline-ring"
                    >
                      {groupTitle}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div
              ref={listRef}
              className="flex min-w-0 flex-col gap-16"
            >
              {faqGroups.map(({ id, questions, title: groupTitle }) => (
                <section
                  key={id}
                  id={id}
                  aria-labelledby={`${id}-title`}
                  className="scroll-mt-6"
                >
                  <h2
                    id={`${id}-title`}
                    className="mb-5 font-grenze text-[44px] leading-none font-semibold"
                  >
                    {groupTitle}
                  </h2>
                  {questions.map((item) => (
                    <Question
                      key={item.id}
                      {...item}
                    />
                  ))}
                </section>
              ))}

              <Link
                to="/game-worlds/create"
                className={clsx(
                  valleyButtonClassName,
                  'h-14.5 self-start px-6.5 text-[21px]',
                )}
              >
                Create new world
              </Link>
            </div>
          </div>
        </main>
        <ValleyFooter />
      </div>
    </PageContents>
  );
};

export default FrequentlyAskedQuestionsPage;
