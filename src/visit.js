// Mencatat satu kunjungan per sesi browser per hari.
export function recordVisit() {
  const visitKey = `najibPortfolioVisit:${new Date().toLocaleDateString("en-CA")}`;
  try {
    if (sessionStorage.getItem(visitKey)) return;
    sessionStorage.setItem(visitKey, "1");
    if (!navigator.sendBeacon("/api/analytics/pageview")) {
      throw new Error("Kunjungan tidak dapat dicatat oleh browser.");
    }
  } catch (error) {
    console.error("Penyimpanan sesi browser tidak tersedia; kunjungan tidak dicatat.", error);
  }
}
