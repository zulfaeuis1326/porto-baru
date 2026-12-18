// Validasi dan pembersihan semua input dari klien. Fungsi mengembalikan null bila data tidak valid.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ID_PATTERN = /^[a-f0-9]{24}$/;
const PROJECT_ARTS = ["network", "security", "web", "server", "cloud", "mobile", "database", "monitoring"];

export function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

export function isValidId(value) {
  return typeof value === "string" && ID_PATTERN.test(value);
}

export function cleanUrl(value, maxLength = 200) {
  const text = cleanText(value, maxLength);
  if (!text) return "";
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

// Gambar: alamat https atau gambar yang diunggah ke server ini.
export function cleanImage(value) {
  const text = cleanText(value, 500);
  if (!text || /^\/api\/media\/[a-f0-9]{24}$/.test(text)) return text;
  return cleanUrl(text, 500);
}

function cleanEntries(entries, fields, requiredFields) {
  if (!Array.isArray(entries) || entries.length > 100) return null;
  const cleaned = entries.map((entry) => {
    if (!isRecord(entry)) return null;
    const result = Object.fromEntries(fields.map(([field, maxLength]) => [field, cleanText(entry[field], maxLength)]));
    return requiredFields.some((field) => !result[field]) ? null : result;
  });
  return cleaned.some((entry) => !entry) ? null : cleaned;
}

export function cleanContent(value) {
  if (!isRecord(value) || !isRecord(value.profile) || !isRecord(value.settings)) return null;
  const profile = {
    heroTitle: cleanText(value.profile.heroTitle, 64),
    heroDescription: cleanText(value.profile.heroDescription, 240),
    email: cleanText(value.profile.email, 254),
    location: cleanText(value.profile.location, 80),
    github: cleanUrl(value.profile.github),
    linkedin: cleanUrl(value.profile.linkedin)
  };
  if (!profile.heroTitle || !profile.heroDescription || !EMAIL_PATTERN.test(profile.email)
    || profile.github === null || profile.linkedin === null) return null;

  const projects = cleanEntries(value.projects, [["type", 64], ["title", 100], ["art", 20], ["symbol", 12], ["image", 500], ["description", 280], ["tech", 120], ["link", 300]], ["type", "title"]);
  const services = cleanEntries(value.services, [["symbol", 12], ["title", 100], ["description", 400]], ["title", "description"]);
  const experiences = cleanEntries(value.experiences, [["role", 100], ["organization", 100], ["period", 60], ["description", 500]], ["role", "organization", "period", "description"]);
  const testimonials = cleanEntries(value.testimonials, [["name", 100], ["role", 100], ["quote", 500]], ["name", "role", "quote"]);
  const settings = {
    siteName: cleanText(value.settings.siteName, 40),
    showProjects: value.settings.showProjects === true,
    showServices: value.settings.showServices === true,
    showExperience: value.settings.showExperience === true,
    showTestimonials: value.settings.showTestimonials === true,
    // Menu baru: data lama belum punya pengaturan ini, jadi bawaannya tampil.
    showDownloads: value.settings.showDownloads !== false,
    showArticles: value.settings.showArticles !== false
  };
  projects?.forEach((project) => { project.image = cleanImage(project.image); project.link = cleanUrl(project.link, 300); });
  if (!settings.siteName || !projects || projects.some((project) => !PROJECT_ARTS.includes(project.art) || project.image === null || project.link === null)
    || !services || !experiences || !testimonials) return null;
  return { profile, projects, services, experiences, testimonials, settings };
}

export function cleanContactMessage(body) {
  if (!isRecord(body)) return null;
  const name = cleanText(body.name, 100);
  const email = cleanText(body.email, 254);
  const message = cleanText(body.message, 2000);
  if (!name || !EMAIL_PATTERN.test(email) || message.length < 5) return null;
  return { name, email, message };
}
