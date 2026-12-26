import { clsx } from 'clsx';
import { useState } from 'react';
import {
  FaDownload,
  FaEllipsis,
  FaShareNodes,
  FaSpinner,
  FaTrash,
} from 'react-icons/fa6';
import { IoCopyOutline } from 'react-icons/io5';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { env } from '@pillage-first/utils/env';
import {
  encodeAppVersionToDatabaseUserVersion,
  isSupportedDatabaseUserVersion,
} from '@pillage-first/utils/version';
import { ShareGameWorldDialog } from 'app/(public)/(game-worlds)/(index)/components/share-game-world-dialog';
import { useGameWorldActions } from 'app/(public)/(game-worlds)/hooks/use-game-world-actions';
import type { GameWorldListingEntry } from 'app/(public)/(game-worlds)/utils/game-world-listing';
import { valleyButtonClassName } from 'app/(public)/components/valley-brand';
import { tribeProfiles } from 'app/(public)/utils/tribe-profiles';
import { Alert } from 'app/components/ui/alert';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from 'app/components/ui/popover';
import { useIntl } from 'app/hooks/use-intl';
import { getPocketDeviceIdentity } from 'app/utils/pocket-sync';
import { daysSince } from 'app/utils/time';

type ServerCardProps = {
  server: GameWorldListingEntry;
};

export const ServerCard = ({ server }: ServerCardProps) => {
  const intl = useIntl();
  const [isActionsOpen, setIsActionsOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const {
    exportGameWorld,
    isExportGameWorldPending,
    duplicateGameWorld,
    isDuplicateGameWorldPending,
    deleteGameWorld,
    isDeleteGameWorldPending,
  } = useGameWorldActions();

  const isActionPending =
    isExportGameWorldPending ||
    isDuplicateGameWorldPending ||
    isDeleteGameWorldPending;

  const appVersion = env.VERSION;

  const gameWorldVersion = server.version ?? '0.0.0';

  const shouldDisplayGameWorldOutdatedAlert = !isSupportedDatabaseUserVersion(
    encodeAppVersionToDatabaseUserVersion(gameWorldVersion),
    appVersion,
  );

  const myDeviceId = env.SERVER_WORLD_STORAGE
    ? getPocketDeviceIdentity().deviceId
    : null;
  const activeLease =
    server.lease && server.lease.expiresAt > Date.now() ? server.lease : null;
  const isLeasedByThisDevice =
    activeLease !== null && activeLease.deviceId === myDeviceId;

  const details = [
    {
      label: 'Tribe',
      value: tribeProfiles[server.playerConfiguration.tribe].name,
    },
    { label: 'Speed', value: `${server.configuration.speed}x` },
    {
      label: 'Map',
      value: `${server.configuration.mapSize}x${server.configuration.mapSize}`,
    },
    { label: 'Founded', value: daysSince(server.createdAt, intl) },
    {
      label: 'Saved',
      value: env.SERVER_WORLD_STORAGE ? 'On your Pocket' : 'In this browser',
    },
    { label: 'Seed', value: server.seed },
    { label: 'Version', value: gameWorldVersion },
  ];

  return (
    <div className="flex flex-col gap-4 border-border bg-card p-6 lg:rounded-[14px] lg:border lg:px-7">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
        <div className="min-w-0 flex-[1_1_380px]">
          <h2 className="font-grenze text-[40px] leading-[1.1] font-semibold wrap-break-word md:text-[46px]">
            {server.name}
          </h2>
          <dl className="mt-3 flex flex-wrap gap-x-6.5 gap-y-1.5 text-[17px]">
            {details.map(({ label, value }) => (
              <div
                key={label}
                className="flex gap-1.5"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
          {activeLease && (
            <p className="mt-2 text-[17px] text-primary">
              {isLeasedByThisDevice
                ? 'Active on this device'
                : `Active on ${activeLease.deviceName}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Popover
            open={isActionsOpen}
            onOpenChange={setIsActionsOpen}
          >
            <PopoverTrigger
              render={
                <Button
                  aria-label="Game world actions"
                  aria-busy={isActionPending}
                  className="size-13 rounded-lg border-input"
                  disabled={isActionPending}
                  size="icon"
                  variant="outline"
                >
                  {isActionPending ? (
                    <FaSpinner className="animate-spin" />
                  ) : (
                    <FaEllipsis />
                  )}
                </Button>
              }
            />
            <PopoverContent
              align="end"
              className="rounded-lg p-1 shadow-xl"
              side="bottom"
            >
              <div className="flex flex-col">
                <Button
                  className="h-8 justify-start gap-2 px-2 text-xs"
                  disabled={isActionPending}
                  variant="ghost"
                  onClick={() => {
                    setIsActionsOpen(false);
                    setIsShareOpen(true);
                  }}
                >
                  <FaShareNodes className="text-muted-foreground size-3.5" />
                  Share game world
                </Button>
                <Button
                  className="h-8 justify-start gap-2 px-2 text-xs"
                  disabled={isActionPending}
                  variant="ghost"
                  onClick={() => {
                    setIsActionsOpen(false);
                    exportGameWorld({ server });
                  }}
                >
                  {isExportGameWorldPending ? (
                    <FaSpinner className="text-muted-foreground animate-spin size-3.5" />
                  ) : (
                    <FaDownload className="text-muted-foreground size-3.5" />
                  )}
                  <span>
                    {isExportGameWorldPending
                      ? 'Exporting game world...'
                      : 'Export game world'}
                  </span>
                </Button>
                <Button
                  className="h-8 justify-start gap-2 px-2 text-xs"
                  disabled={isActionPending}
                  variant="ghost"
                  onClick={() => {
                    setIsActionsOpen(false);
                    duplicateGameWorld({ server });
                  }}
                >
                  {isDuplicateGameWorldPending ? (
                    <FaSpinner className="text-muted-foreground animate-spin size-3.5" />
                  ) : (
                    <IoCopyOutline className="text-muted-foreground size-3.5" />
                  )}
                  <span>
                    {isDuplicateGameWorldPending
                      ? 'Duplicating game world...'
                      : 'Duplicate game world'}
                  </span>
                </Button>
                <Button
                  className="h-8 justify-start gap-2 px-2 text-xs text-destructive hover:text-destructive"
                  disabled={isActionPending}
                  variant="ghost"
                  onClick={() => {
                    setIsActionsOpen(false);
                    setIsDeleteConfirmOpen(true);
                  }}
                >
                  {isDeleteGameWorldPending ? (
                    <FaSpinner className="animate-spin size-3.5" />
                  ) : (
                    <FaTrash className="size-3.5" />
                  )}
                  <span>
                    {isDeleteGameWorldPending
                      ? 'Deleting game world...'
                      : 'Delete game world'}
                  </span>
                </Button>
              </div>
            </PopoverContent>
          </Popover>
          {!shouldDisplayGameWorldOutdatedAlert && (
            <Link
              to={`/game/${server.slug}/v-1/resources`}
              className={clsx(valleyButtonClassName, 'h-13 px-8.5 text-xl')}
            >
              Enter world
            </Link>
          )}
        </div>
      </div>
      {shouldDisplayGameWorldOutdatedAlert && (
        <Alert variant="error">
          This game world is incompatible with the latest version of the app.
          Check out{' '}
          <Link
            className="underline"
            to="/frequently-asked-questions#updating-game-worlds-to-latest-version"
          >
            frequently asked questions
          </Link>{' '}
          for more information.
        </Alert>
      )}
      <ShareGameWorldDialog
        server={server}
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
      />
      <Dialog
        open={isDeleteConfirmOpen}
        onOpenChange={(open) => {
          if (!open && isDeleteGameWorldPending) {
            return;
          }
          setIsDeleteConfirmOpen(open);
        }}
      >
        <DialogContent closeDisabled={isDeleteGameWorldPending}>
          <DialogHeader>
            <DialogTitle>Delete game world?</DialogTitle>
            <DialogDescription>
              This will permanently delete <strong>{server.name}</strong> and
              all of its progress. This action cannot be undone. Consider
              exporting a backup first if you may want to restore it later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-wrap">
            <Button
              variant="outline"
              disabled={isActionPending}
              onClick={() => {
                exportGameWorld({ server });
              }}
            >
              <FaDownload className="size-3.5" />
              Export backup
            </Button>
            <Button
              variant="outline"
              disabled={isDeleteGameWorldPending}
              onClick={() => setIsDeleteConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={isDeleteGameWorldPending}
              onClick={() => {
                deleteGameWorld(
                  { server },
                  {
                    onSuccess: (updatedServers) => {
                      setIsDeleteConfirmOpen(false);
                      if (updatedServers) {
                        toast.success(`Deleted "${server.name}"`);
                      }
                    },
                  },
                );
              }}
            >
              {isDeleteGameWorldPending ? (
                <FaSpinner className="animate-spin size-3.5" />
              ) : (
                <FaTrash className="size-3.5" />
              )}
              {isDeleteGameWorldPending ? 'Deleting...' : 'Delete world'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
