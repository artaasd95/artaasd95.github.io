export interface ContactInfo {
  email: string;
  linkedin_label: string;
  linkedin_url: string;
  github_label: string;
  github_url: string;
}

export interface ExperienceBullet {
  lead: string;
  text: string;
}

export interface ExperienceItem {
  company: string;
  role: string;
  dates: string;
  tags: string[];
  bullets: ExperienceBullet[];
}

export interface ProjectItem {
  name: string;
  url: string | null;
  badge: string;
  tech: string[];
  tags: string[];
  desc: string;
}

export interface SkillGroup {
  category: string;
  items: string[];
}

export interface EducationItem {
  degree: string;
  school: string;
  detail: string;
}

export interface CertificationItem {
  title: string;
  issuer: string;
  url: string;
}

export interface ResumeData {
  variant: string;
  name: string;
  headline: string;
  subheadline: string;
  contact: ContactInfo;
  focusAreas: string[];
  summary: string;
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillGroup[];
  education: EducationItem[];
  certifications: CertificationItem[];
}
