import { DEFAULT_PROFILE } from "./profile.js";

export const CONTENT_UPDATE_STORAGE_KEY = "najibPortfolioContentUpdated";

export const DEFAULT_CONTENT = Object.freeze({
  profile: DEFAULT_PROFILE,
  projects: [
    { type: "Infrastructure", title: "Lab MikroTik CHR", art: "network", symbol: "▦" },
    { type: "Network Security", title: "Secure VLAN Lab", art: "security", symbol: "◇" },
    { type: "Web Development", title: "Website Kedai Kita", art: "web", symbol: "</>" }
  ],
  services: [
    { symbol: "▦", title: "Routing & Switching", description: "Konfigurasi VLAN, subnetting, routing, dan konektivitas jaringan." },
    { symbol: "◇", title: "Network Security", description: "Firewall, segmentasi, dan perlindungan lapisan dasar infrastruktur." },
    { symbol: "▤", title: "IT Documentation", description: "Topologi, diagram, konfigurasi, dan catatan troubleshooting." },
    { symbol: "</>", title: "Web Development", description: "Website responsif yang cepat, jelas, dan mudah dipelihara." }
  ],
  experiences: [],
  testimonials: [],
  settings: {
    siteName: "NAJIB",
    showProjects: true,
    showServices: true,
    showExperience: true,
    showTestimonials: true,
    showDownloads: true,
    showArticles: true
  }
});
