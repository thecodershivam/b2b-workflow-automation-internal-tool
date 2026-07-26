import type { StructuredCv } from "@/types";

// Defensive normalizer: coerces AI-generated structuredCv into the shape
// HarvardCvDocument needs. Prevents PDF rendering crashes when Opus returns
// strings where arrays are expected, or vice versa.

function asString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(asString).filter(Boolean).join(", ");
  if (typeof v === "object") return "";
  return String(v);
}

function asStringArray(v: unknown): string[] {
  if (v === null || v === undefined) return [];
  if (Array.isArray(v)) return v.map(asString).filter(Boolean);
  if (typeof v === "string") {
    // single bullet returned as a string → wrap; or comma-separated list
    return v.includes("\n") ? v.split("\n").map((s) => s.trim()).filter(Boolean) : [v];
  }
  return [];
}

export function normalizeStructuredCv(raw: unknown): StructuredCv {
  const data = (raw ?? {}) as Record<string, unknown>;

  const contactRaw = (data.contact ?? {}) as Record<string, unknown>;
  const contact = {
    phone: asString(contactRaw.phone) || undefined,
    email: asString(contactRaw.email) || undefined,
    linkedin: asString(contactRaw.linkedin) || undefined,
    location: asString(contactRaw.location) || undefined,
  };

  // skillSections: prefer new shape; migrate legacy technicalSkills.
  let skillSectionsRaw = data.skillSections;
  if (!Array.isArray(skillSectionsRaw)) {
    const legacy = (data as { technicalSkills?: unknown }).technicalSkills;
    skillSectionsRaw = Array.isArray(legacy)
      ? [{ sectionTitle: "Technical Skills", skills: legacy }]
      : [];
  }
  const skillSections = (skillSectionsRaw as unknown[]).map((s) => {
    const section = (s ?? {}) as Record<string, unknown>;
    const skillsArr = Array.isArray(section.skills) ? section.skills : [];
    return {
      sectionTitle: asString(section.sectionTitle) || "Skills",
      skills: skillsArr.map((sk) => {
        const skill = (sk ?? {}) as Record<string, unknown>;
        return {
          category: asString(skill.category),
          items: asString(skill.items),
        };
      }),
    };
  });

  const experienceRaw = Array.isArray(data.experience) ? data.experience : [];
  const experience = experienceRaw.map((e) => {
    const exp = (e ?? {}) as Record<string, unknown>;
    return {
      role: asString(exp.role),
      company: asString(exp.company),
      location: asString(exp.location) || undefined,
      startDate: asString(exp.startDate),
      endDate: asString(exp.endDate),
      bullets: asStringArray(exp.bullets),
    };
  });

  const educationRaw = Array.isArray(data.education) ? data.education : [];
  const education = educationRaw.map((e) => {
    const edu = (e ?? {}) as Record<string, unknown>;
    return {
      degree: asString(edu.degree),
      institution: asString(edu.institution),
      year: asString(edu.year) || undefined,
    };
  });

  let additionalRaw = data.additionalSections;
  if (!Array.isArray(additionalRaw)) {
    const legacyCerts = (data as { certifications?: unknown }).certifications;
    additionalRaw = Array.isArray(legacyCerts) && legacyCerts.length > 0
      ? [{ title: "Certifications", items: legacyCerts }]
      : undefined;
  }
  const additionalSections = Array.isArray(additionalRaw)
    ? additionalRaw.map((s) => {
        const section = (s ?? {}) as Record<string, unknown>;
        return {
          title: asString(section.title),
          items: asStringArray(section.items),
        };
      })
    : undefined;

  return {
    fullName: asString(data.fullName),
    title: asString(data.title),
    contact,
    summary: asString(data.summary),
    skillSections,
    experience,
    education,
    additionalSections,
  };
}
