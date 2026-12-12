import type { PropsWithChildren } from 'react';

export const CombatSimulatorParticipantControlsTable = ({
  children,
}: PropsWithChildren) => {
  return <table className="w-full border-collapse text-left">{children}</table>;
};
