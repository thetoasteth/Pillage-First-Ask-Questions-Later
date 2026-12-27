import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { randomInt } from 'moderndash';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { z } from 'zod';
import {
  npcVillageNameAdjectives,
  npcVillageNameNouns,
} from '@pillage-first/game-assets/village';
import type { Server } from '@pillage-first/types/models/server';
import {
  type PlayableTribe,
  playableTribeSchema,
  tribeSchema,
} from '@pillage-first/types/models/tribe';
import { env } from '@pillage-first/utils/env';
import { useBrowserStorageQuota } from 'app/(public)/(game-worlds)/(create)/hooks/use-browser-storage-quota';
import type {
  CreateNewGameWorldWorkerPayload,
  CreateNewGameWorldWorkerResponse,
} from 'app/(public)/(game-worlds)/(create)/workers/create-new-game-world-worker';
import CreateNewGameWorldWorker from 'app/(public)/(game-worlds)/(create)/workers/create-new-game-world-worker?worker&url';
import { useGameWorldActions } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import {
  valleyButtonClassName,
  valleyOutlineButtonClassName,
} from 'app/(public)/components/valley-brand';
import { availableServerCacheKey } from 'app/(public)/constants/query-keys';
import { tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from 'app/components/ui/form';
import { Input } from 'app/components/ui/input';
import { pushGameWorldCreated } from 'app/instrumentation/product-events';
import { reportError } from 'app/instrumentation/report-error';
import { randomUuid } from 'app/utils/random-uuid';
import { invalidateQueries } from 'app/utils/react-query';
import { createServerWorld } from 'app/utils/server-worlds-api';

const createServerFormSchema = z.strictObject({
  seed: z.string().min(1, { error: 'Seed is required' }),
  name: z.string().min(1, { error: 'Server name is required' }),
  configuration: z.strictObject({
    speed: z
      .enum(['1', '2', '3', '5', '10'])
      // @ts-expect-error: I don't know how to solve this one, speed is expected to be number, but if I use z.literal to use exact numbers
      // fom completely breaks
      .overwrite((val) => Number.parseInt(val, 10)),
    mapSize: z
      .enum(['100', '200'])
      // @ts-expect-error
      .overwrite((val) => Number.parseInt(val, 10)),
  }),
  playerConfiguration: z.strictObject({
    name: z.string().min(1, { error: 'Player name is required' }),
    tribe: tribeSchema,
  }),
  gameplay: z.strictObject({
    areOfflineNpcAttacksEnabled: z.boolean(),
  }),
});

const generateSeed = (length = 10): string => {
  return randomUuid().replaceAll('-', '').substring(0, length);
};

type CreateServerFormValues = z.infer<typeof createServerFormSchema>;

const tribeOrder: PlayableTribe[] = [
  'gauls',
  'romans',
  'teutons',
  'huns',
  'egyptians',
];

const speedOptions = ['1', '2', '3', '5', '10'].map((value) => ({
  value,
  label: `${value}x`,
}));

const mapSizeOptions = ['100', '200'].map((value) => ({
  value,
  label: `${value}x${value}`,
}));

const labelClassName = 'text-base! font-semibold!';

const inputClassName =
  'h-12! rounded-lg! border-0! bg-[#f7f6e6]! px-3.5! text-base! text-meadow-foreground! placeholder:text-[#5b6b5d]!';

type ChoiceGroupProps = {
  legend: string;
  name: string;
  options: { value: string; label: string }[];
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  className: string;
};

const ChoiceGroup = ({
  legend,
  name,
  options,
  value,
  disabled,
  onChange,
  className,
}: ChoiceGroupProps) => {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 font-semibold">{legend}</legend>
      <div className={clsx('grid gap-2', className)}>
        {options.map((option) => (
          <label
            key={option.value}
            className="flex h-12 cursor-pointer items-center justify-center rounded-lg border-2 border-input font-semibold transition-colors hover:border-primary has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-default has-disabled:opacity-50"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
};

const createServerFromFormValues = (values: CreateServerFormValues) => {
  const id = randomUuid();
  const slug = `s-${id.slice(0, 4)}`;

  return {
    id: randomUuid(),
    slug,
    version: env.VERSION,
    createdAt: Date.now(),
    ...values,
    configuration: {
      ...values.configuration,
      culturePointsRequirementSpeed: 1,
    },
  };
};

type MutateArgs = {
  server: Server;
};

export const CreateNewGameWorldForm = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { createGameWorld, deleteGameWorldData } = useGameWorldActions();
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);
  const {
    checkStorageQuota,
    hasUnavailableStorageQuota,
    isCheckingStorageQuota,
  } = useBrowserStorageQuota();
  const generationOverviewRef = useRef<HTMLDivElement>(null);

  const steps = [
    t('Generating map tiles...'),
    t('Generating oasis...'),
    t('Generating players...'),
    t('Generating villages...'),
    t('Finalizing world generation...'),
  ];
  const completedConnectorCount = Math.min(
    Math.max(currentStepIndex, 0),
    steps.length - 1,
  );
  const generationProgress =
    (completedConnectorCount / (steps.length - 1)) * 100;

  const {
    mutate: createServer,
    isError,
    error,
    isPending,
    isSuccess,
  } = useMutation<Server, Error, MutateArgs>({
    mutationFn: async ({ server }) => {
      if (env.SERVER_WORLD_STORAGE) {
        const created = await createServerWorld(server, () => {
          setCurrentStepIndex((currentIndex) => currentIndex + 1);
        });
        setCurrentStepIndex(steps.length);
        return created;
      }

      return new Promise<Server>((resolve, reject) => {
        const worker = new Worker(CreateNewGameWorldWorker, { type: 'module' });
        const channel = new MessageChannel();

        worker.postMessage(
          {
            server,
            port: channel.port2,
          } satisfies CreateNewGameWorldWorkerPayload,
          [channel.port2],
        );

        channel.port1.addEventListener(
          'message',
          (event: MessageEvent<CreateNewGameWorldWorkerResponse>) => {
            const { data } = event;

            if (data.type === 'progress') {
              setCurrentStepIndex((currentIndex) => {
                return currentIndex + 1;
              });
            } else if (data.type === 'result') {
              setCurrentStepIndex(steps.length);
              worker.terminate();
              channel.port1.close();
              resolve(server);
            } else if (data.type === 'error') {
              const error = new Error(data.message);
              if (data.stack) {
                error.stack = data.stack;
              }

              reportError(error, 'Game world seeding failed', {
                source: 'CreateNewGameWorldForm',
              });

              worker.terminate();
              channel.port1.close();
              reject(error);
            }
          },
        );

        channel.port1.start();

        worker.addEventListener('error', (err) => {
          worker.terminate();
          channel.port1.close();
          reject(err);
        });
      });
    },
    onMutate: () => {
      setCurrentStepIndex(0);
    },
    onSuccess: async (createdServer, _vars, _onMutateResult, context) => {
      pushGameWorldCreated(createdServer);

      await createGameWorld({ server: createdServer });
      await invalidateQueries(context, [[availableServerCacheKey]]);
      await navigate(`/game/${createdServer.slug}/v-1/resources`);
    },
    onError: (_, { server }) => {
      if (!env.SERVER_WORLD_STORAGE) {
        deleteGameWorldData({ server });
      }
    },
  });

  const form = useForm<CreateServerFormValues>({
    resolver: zodResolver(createServerFormSchema),
    defaultValues: {
      seed: '',
      name: '',
      configuration: {
        speed: '1',
        mapSize: '100',
      },
      playerConfiguration: {
        name: 'Player',
        tribe: 'gauls',
      },
      gameplay: {
        areOfflineNpcAttacksEnabled: true,
      },
    },
  });

  const onSubmit = async (values: CreateServerFormValues) => {
    if (!env.SERVER_WORLD_STORAGE) {
      const isStorageUnavailable = await checkStorageQuota();

      if (isStorageUnavailable) {
        return;
      }
    }

    const server = createServerFromFormValues(values);

    // @ts-expect-error - Not an error, values for speed and mapSize are already cast as numbers
    createServer({ server });
  };

  useEffect(() => {
    const adjectiveIndex = randomInt(0, npcVillageNameAdjectives.length - 1);
    const nounIndex = randomInt(0, npcVillageNameNouns.length - 1);

    const adjective = npcVillageNameAdjectives[adjectiveIndex];
    const noun = npcVillageNameNouns[nounIndex];

    form.setValue('seed', generateSeed());
    form.setValue('name', `${adjective}${noun}`);
  }, [form]);

  useEffect(() => {
    if (!isPending) {
      return;
    }

    requestAnimationFrame(() => {
      generationOverviewRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    });
  }, [isPending]);

  // Landing page links preselect a tribe. Applied after hydration because the
  // page is prerendered without a query string.
  const requestedTribe = searchParams.get('tribe');

  useEffect(() => {
    const { success, data } = playableTribeSchema.safeParse(requestedTribe);

    if (success) {
      form.setValue('playerConfiguration.tribe', data);
    }
  }, [form, requestedTribe]);

  const tribe =
    tribeProfiles[form.watch('playerConfiguration.tribe') as PlayableTribe];
  const isFormDisabled = isPending || isSuccess;

  return (
    <div className="relative">
      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className={clsx(
            (isPending ||
              (!env.SERVER_WORLD_STORAGE && hasUnavailableStorageQuota)) &&
              'blur-sm pointer-events-none',
          )}
        >
          <h1
            id="tribe-heading"
            className="mt-8.5 mb-5.5 font-grenze text-5xl leading-none font-semibold md:text-[56px]"
          >
            Choose your tribe
          </h1>
          <FormField
            control={form.control}
            name="playerConfiguration.tribe"
            render={({ field }) => (
              <fieldset
                aria-labelledby="tribe-heading"
                disabled={isFormDisabled}
                className="grid grid-cols-3 gap-2.5 md:grid-cols-5 md:gap-3.5"
              >
                {tribeOrder.map((id) => (
                  <label
                    key={id}
                    className="cursor-pointer rounded-xl border-3 border-card bg-card px-1 py-3 text-center transition-colors hover:border-input has-checked:border-primary has-checked:bg-meadow has-checked:text-meadow-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-disabled:cursor-default md:px-3 md:pt-4 md:pb-3.5"
                  >
                    <input
                      type="radio"
                      name={field.name}
                      value={id}
                      checked={field.value === id}
                      onChange={() => field.onChange(id)}
                      className="sr-only"
                    />
                    <img
                      src={tribeProfiles[id].mainBuildingSrc}
                      alt=""
                      width={320}
                      height={320}
                      className="block h-20 w-full object-contain md:h-37.5"
                    />
                    <span className="mt-2.5 block text-base font-semibold md:text-[19px]">
                      {tribeProfiles[id].name}
                    </span>
                  </label>
                ))}
              </fieldset>
            )}
          />

          <div className="mt-9 grid gap-x-14 gap-y-8 md:grid-cols-2">
            <div aria-live="polite">
              <h2 className="font-grenze text-[38px] leading-[1.05] font-semibold">
                {tribe.playstyle}
              </h2>
              <p className="mt-3.5 max-w-[48ch]">{tribe.strengths}</p>
              <p className="mt-2.5 max-w-[48ch]">
                {tribe.wallName}: {tribe.wallBonus}
              </p>
              <img
                src={tribe.valleySrc}
                srcSet={tribe.valleySrcSet}
                sizes="(min-width: 48rem) 50vw, 100vw"
                alt={`A walled settlement of the ${tribe.name} in a wide valley`}
                width={1280}
                height={800}
                className="mt-5.5 block h-72.5 w-full rounded-xl object-cover"
              />
            </div>

            <div className="flex flex-col gap-5">
              <div className="grid grid-cols-2 items-start gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  disabled={isFormDisabled}
                  render={({ field }) => (
                    <FormItem className="flex min-w-0 flex-col gap-1.5">
                      <FormLabel className={labelClassName}>
                        World name
                      </FormLabel>
                      <FormControl>
                        <Input
                          className={inputClassName}
                          placeholder="New World"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="playerConfiguration.name"
                  disabled={isFormDisabled}
                  render={({ field }) => (
                    <FormItem className="flex min-w-0 flex-col gap-1.5">
                      <FormLabel className={labelClassName}>
                        Your name
                      </FormLabel>
                      <FormControl>
                        <Input
                          className={inputClassName}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="configuration.speed"
                render={({ field }) => (
                  <ChoiceGroup
                    legend="Game speed"
                    name={field.name}
                    options={speedOptions}
                    value={field.value}
                    disabled={isFormDisabled}
                    onChange={field.onChange}
                    className="grid-cols-5"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="configuration.mapSize"
                render={({ field }) => (
                  <ChoiceGroup
                    legend="Map size"
                    name={field.name}
                    options={mapSizeOptions}
                    value={field.value}
                    disabled={isFormDisabled}
                    onChange={field.onChange}
                    className="grid-cols-2"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="seed"
                render={({ field }) => (
                  <FormItem className="flex flex-col gap-1.5">
                    <FormLabel className={labelClassName}>Map seed</FormLabel>
                    <div className="flex gap-2">
                      <FormControl>
                        <Input
                          className={inputClassName}
                          disabled={isFormDisabled}
                          placeholder="abc123"
                          {...field}
                        />
                      </FormControl>
                      <button
                        type="button"
                        aria-label={t('Randomize seed')}
                        disabled={isFormDisabled}
                        onClick={() => field.onChange(generateSeed())}
                        className={clsx(
                          valleyOutlineButtonClassName,
                          'h-12 shrink-0 border-2 border-input px-4.5',
                        )}
                      >
                        {t('Shuffle')}
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {isError && <Alert variant="error">{error.message}</Alert>}

              <button
                type="submit"
                disabled={
                  isFormDisabled ||
                  (!env.SERVER_WORLD_STORAGE &&
                    (isCheckingStorageQuota || hasUnavailableStorageQuota))
                }
                className={clsx(valleyButtonClassName, 'h-14.5 text-[19px]')}
              >
                Create world
              </button>
              <p className="text-[15px] text-muted-foreground">
                {env.SERVER_WORLD_STORAGE
                  ? 'Saved to your Pocket.'
                  : 'Saved in this browser.'}{' '}
                The game is still in development, so an update may make existing
                worlds incompatible.
              </p>
            </div>
          </div>
        </form>
      </Form>
      {!env.SERVER_WORLD_STORAGE && hasUnavailableStorageQuota && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-xs z-10 rounded-md">
          <div className="flex flex-col gap-4 p-4 shadow-2xl rounded-lg border border-border bg-background max-w-sm w-full mx-4">
            <div className="flex flex-col gap-2">
              <Text
                as="h2"
                className="text-base font-semibold"
              >
                Browser storage is unavailable
              </Text>
              <Alert variant="error">
                Pillage First! requires access to browser storage to function
                properly. Your browser does not allow data storage. This issue
                happens most often in iOS Safari's Private Mode. Please turn off
                Private Mode, then try again.
              </Alert>
            </div>
          </div>
        </div>
      )}
      {isPending && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-xs z-10 rounded-md">
          <div
            ref={generationOverviewRef}
            className="flex flex-col gap-4 p-6 shadow-2xl rounded-lg border border-border bg-background max-w-sm w-full mx-4"
          >
            <div className="flex flex-col gap-1">
              <Text
                as="h2"
                className="text-base font-semibold"
              >
                {t('Creating your world')}
              </Text>
              <Text className="text-sm text-muted-foreground">
                {t('Laying roads, marking oases, and settling villages.')}
              </Text>
            </div>

            <div className="flex flex-col relative">
              <div
                className="absolute left-1.5 top-2 bottom-2 w-0.5 bg-muted-foreground/20"
                aria-hidden="true"
              />
              <div
                className="absolute left-1.5 top-2 bottom-2 w-0.5 overflow-hidden rounded-full"
                aria-hidden="true"
              >
                <div
                  className="w-full rounded-full bg-success transition-[height]"
                  style={{ height: `${generationProgress}%` }}
                />
              </div>
              {steps.map((step, index) => {
                const isCompleted = index < currentStepIndex;
                const isCurrent = index === currentStepIndex;

                return (
                  <div
                    key={step}
                    className="flex items-center gap-4 relative py-1.5"
                  >
                    <div
                      className={clsx(
                        'relative z-10 flex items-center justify-center size-6 rounded-full bg-background border-4 border-background box-content -ml-2.25',
                      )}
                    >
                      <div
                        className={clsx(
                          'size-3 rounded-full transition-colors',
                          isCompleted ? 'bg-success' : 'bg-muted-foreground/30',
                          isCurrent && 'bg-muted-foreground/60 animate-pulse',
                        )}
                      />
                    </div>
                    <Text
                      className={clsx(
                        'text-sm transition-colors',
                        isCompleted && 'text-foreground font-medium',
                        isCurrent && 'text-primary font-semibold',
                        !isCompleted && !isCurrent && 'text-muted-foreground',
                      )}
                    >
                      {step}
                    </Text>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
