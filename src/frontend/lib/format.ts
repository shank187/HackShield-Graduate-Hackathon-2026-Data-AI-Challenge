const euros = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0 });
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const percent = new Intl.NumberFormat("en-GB", { style: "percent" });

const score = new Intl.NumberFormat("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const formatScore = (value: number) => score.format(value);
export const formatEuros = (amount: number) => euros.format(amount);
export const formatDay = (isoDate: string) => day.format(new Date(isoDate));
export const formatPercent = (ratio: number) => percent.format(ratio);
export const words = (code: string) => code.replaceAll("_", " ").toLowerCase();
