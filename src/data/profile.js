export const DEFAULT_PROFILE = Object.freeze({
  heroTitle: "NAJIB.",
  heroDescription: "Membangun konektivitas yang aman, konfigurasi jaringan yang rapi, dan pengalaman digital yang mudah digunakan.",
  email: "email@kamu.com",
  location: "",
  github: "",
  linkedin: ""
});

export function isPlaceholderEmail(email) {
  return !email || email === DEFAULT_PROFILE.email;
}
