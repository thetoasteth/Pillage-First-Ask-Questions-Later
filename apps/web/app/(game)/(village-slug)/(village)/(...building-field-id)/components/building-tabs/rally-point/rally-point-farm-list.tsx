import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FaPen } from 'react-icons/fa6';
import { LuChevronRight, LuTrash } from 'react-icons/lu';
import { Bookmark } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/bookmark';
import { CreateFarmListModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/create-farm-list-modal';
import { EditFarmListModal } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/components/farm-list/edit-farm-list-modal';
import { useFarmLists } from 'app/(game)/(village-slug)/(village)/(...building-field-id)/components/building-tabs/rally-point/hooks/use-farm-lists';
import {
  Section,
  SectionContent,
} from 'app/(game)/(village-slug)/components/building-layout';
import { usePlayerVillageListing } from 'app/(game)/(village-slug)/hooks/use-player-village-listing';
import { InformationPopover } from 'app/(game)/components/information-popover';
import { SectionHeader } from 'app/(game)/components/section-header';
import { Text } from 'app/components/text';
import { Button } from 'app/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from 'app/components/ui/dialog';
import { useDialog } from 'app/hooks/use-dialog';

export const RallyPointFarmList = () => {
  const { t } = useTranslation();
  const {
    isOpen: isCreateFarmListModalOpen,
    openModal: openCreateFarmListModalOpen,
    closeModal: closeCreateFarmListModal,
  } = useDialog();
  const {
    isOpen: isEditFarmListModalOpen,
    openModal: openEditFarmListModalOpen,
    closeModal: closeEditFarmListModal,
    data: editModalData,
  } = useDialog<number>();
  const {
    isOpen: isDeleteModalOpen,
    openModal: openDeleteModal,
    closeModal: closeDeleteModal,
    data: deleteModalData,
  } = useDialog<{ id: number; name: string }>();
  const { farmLists, deleteFarmList } = useFarmLists();
  const { playerVillages } = usePlayerVillageListing();

  const farmListsByVillage = useMemo(() => {
    const grouped: Record<number, typeof farmLists> = {};
    for (const list of farmLists) {
      if (!grouped[list.villageId]) {
        grouped[list.villageId] = [];
      }
      grouped[list.villageId].push(list);
    }
    return grouped;
  }, [farmLists]);

  const villagesWithLists = useMemo(() => {
    return playerVillages.filter((v) => farmListsByVillage[v.id]);
  }, [playerVillages, farmListsByVillage]);

  return (
    <Section>
      <SectionContent>
        <SectionHeader title={<Text as="h2">{t('Farm List')}</Text>}>
          <Bookmark tab="farm-list" />
          <InformationPopover ariaLabel={t('Farm List')}>
            <Text>
              {t(
                'The Farm List allows you to manage and send multiple raids quickly and efficiently, saving time and improving resource farming. Each farm list belong to a village and holds up to 100 targets.',
              )}
            </Text>
          </InformationPopover>
        </SectionHeader>
      </SectionContent>
      <SectionContent>
        <Text className="font-medium">
          {t('You currently have {{count}} farm lists.', {
            count: farmLists.length,
          })}
        </Text>
      </SectionContent>
      {villagesWithLists.length > 0 && (
        <SectionContent>
          {villagesWithLists.map((village) => (
            <div
              key={village.id}
              className="flex flex-col gap-2"
            >
              <Text className="font-semibold px-1">{village.name}</Text>
              <div className="flex flex-col gap-2">
                {farmListsByVillage[village.id].map((list) => (
                  <details
                    key={list.id}
                    className="group rounded-lg border border-border bg-card overflow-hidden"
                  >
                    <summary className="flex items-center justify-between p-2 cursor-pointer hover:bg-muted/50 transition-colors list-none">
                      <div className="flex items-center gap-2">
                        <LuChevronRight
                          aria-hidden="true"
                          className="size-4 text-muted-foreground transition-transform group-open:rotate-90"
                        />
                        <Text className="font-medium">{list.name}</Text>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="font-normal text-muted-foreground tabular-nums">
                          {list.targetCount}/100
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          aria-label={t('Edit {{name}}', { name: list.name })}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openEditFarmListModalOpen(list.id);
                          }}
                        >
                          <FaPen className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                          aria-label={t('Delete {{name}}', { name: list.name })}
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            openDeleteModal({ id: list.id, name: list.name });
                          }}
                        >
                          <LuTrash className="size-4" />
                        </Button>
                      </div>
                    </summary>
                    <div className="p-2 border-t border-border bg-muted/10">
                      <Text className="text-sm text-muted-foreground text-center">
                        {t('No targets in this farm list.')}
                      </Text>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </SectionContent>
      )}
      <SectionContent>
        <div className="flex justify-end w-full">
          <Button
            size="fit"
            onClick={() => openCreateFarmListModalOpen()}
          >
            {t('Create new list')}
          </Button>
        </div>
      </SectionContent>
      <CreateFarmListModal
        isOpen={isCreateFarmListModalOpen}
        onClose={closeCreateFarmListModal}
      />
      <EditFarmListModal
        isOpen={isEditFarmListModalOpen}
        id={editModalData!}
        onClose={closeEditFarmListModal}
      />
      <Dialog
        open={isDeleteModalOpen}
        onOpenChange={(open) => !open && closeDeleteModal()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('Delete farm list')}</DialogTitle>
            <DialogDescription>
              {t(
                'Are you sure you want to delete "{{name}}"? This action cannot be undone.',
                { name: deleteModalData?.name ?? '' },
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeDeleteModal}
            >
              {t('Cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (deleteModalData) {
                  deleteFarmList(deleteModalData.id);
                }
                closeDeleteModal();
              }}
            >
              {t('Delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Section>
  );
};
