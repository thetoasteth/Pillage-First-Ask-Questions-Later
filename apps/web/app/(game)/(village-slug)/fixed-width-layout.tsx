import { Outlet } from 'react-router';

const FixedWidthLayout = () => {
  return (
    <main className="mt-2 lg:mt-20 mx-auto max-w-xl xl:max-w-3xl px-safe mb-safe-offset-40 lg:mb-0 lg:px-0">
      <div className="flex flex-col gap-4 p-2.5 bg-card lg:rounded-xl lg:border lg:border-border lg:shadow-xs relative transition-colors">
        <Outlet />
      </div>
    </main>
  );
};

export default FixedWidthLayout;
