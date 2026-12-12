export const formatCompactTimestamp = (timestamp: number, locale: string) => {
  const date = new Date(timestamp);
  const today = new Date();
  const isToday =
    date.getFullYear() === today.getFullYear() &&
    date.getMonth() === today.getMonth() &&
    date.getDate() === today.getDate();

  return isToday
    ? date.toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : date.toLocaleDateString(locale, {
        month: 'short',
        day: 'numeric',
      });
};

export const formatFullTimestamp = (timestamp: number, locale: string) =>
  new Date(timestamp).toLocaleString(locale, {
    dateStyle: 'full',
    timeStyle: 'medium',
  });
