import { clsx } from 'clsx';
import { useState } from 'react';
import {
  FaDownload,
  FaEllipsisVertical,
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
import { Text } from 'app/components/text';
import { Alert } from 'app/components/ui/alert';
import { Badge } from 'app/components/ui/badge';
import { Button } from 'app/components/ui/button';
import { buttonVariants } from 'app/components/ui/cvas/button-cva';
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
  const lastOpened = server.lastOpenedAt ? new Date(server.lastOpenedAt) : null;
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

  const timeSinceCreation = daysSince(server.createdAt, intl);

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

  return (
    <div
      key={server.id}
      className="relative flex flex-col w-full gap-2.5 rounded-xl border border-border bg-card p-4 shadow-sm"
    >
      <Popover
        open={isActionsOpen}
        onOpenChange={setIsActionsOpen}
      >
        <PopoverTrigger
          render={
            <Button
              aria-label="Game world actions"
              aria-busy={isActionPending}
              className="absolute right-3 top-3 rounded-full border-border/70 bg-background/80 shadow-sm backdrop-blur-sm"
              disabled={isActionPending}
              size="icon"
              variant="outline"
            >
              {isActionPending ? (
                <FaSpinner className="animate-spin" />
              ) : (
                <FaEllipsisVertical />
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
      <Text
        as="h2"
        className="pr-10 wrap-break-word"
      >
        {server.name}
      </Text>
      <div className="flex gap-2 flex-wrap">
        <Badge variant="secondary">{server.configuration.speed}x</Badge>
        <Badge
          variant="secondary"
          className="capitalize"
        >
          {server.playerConfiguration.tribe}
        </Badge>
        <Badge variant="secondary">
          {server.configuration.mapSize}x{server.configuration.mapSize}
        </Badge>
        <Badge
          variant={
            shouldDisplayGameWorldOutdatedAlert ? 'destructive' : 'successive'
          }
        >
          v{gameWorldVersion}
        </Badge>
        {activeLease && (
          <Badge variant={isLeasedByThisDevice ? 'secondary' : 'outline'}>
            {isLeasedByThisDevice
              ? 'Active on this device'
              : `Active on ${activeLease.deviceName}`}
          </Badge>
        )}
      </div>
      <div className="flex gap-x-4 gap-y-1 flex-wrap text-sm">
        <span className="flex gap-1.5">
          <Text className="font-medium">Seed:</Text>
          <Text variant="muted">
            <code>{server.seed}</code>
          </Text>
        </span>
        <span className="flex gap-1.5">
          <Text className="font-medium">Created:</Text>
          <Text variant="muted">{timeSinceCreation}</Text>
        </span>
        {lastOpened && (
          <span className="flex gap-1.5">
            <Text
              as="span"
              className="font-medium"
            >
              Last opened:
            </Text>
            <Text
              as="span"
              variant="muted"
            >
              <time dateTime={lastOpened.toISOString()}>
                {daysSince(lastOpened.getTime(), intl)}
              </time>
            </Text>
          </span>
        )}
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
      {!shouldDisplayGameWorldOutdatedAlert && (
        <Link
          to={`/game/${server.slug}/v-1/resources`}
          className={clsx(buttonVariants({ variant: 'default' }), 'w-fit')}
        >
          Enter
        </Link>
      )}
    </div>
  );
};
