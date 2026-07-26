import type { StructuredCv } from "@/types";

export function CvPreview({ data }: { data: StructuredCv }) {
  const contactParts: string[] = [];
  if (data.contact.phone) contactParts.push(data.contact.phone);
  if (data.contact.email) contactParts.push(data.contact.email);
  if (data.contact.linkedin) contactParts.push(data.contact.linkedin);
  if (data.contact.location) contactParts.push(data.contact.location);

  return (
    <div className="bg-white text-[#1a1a2e] p-8 rounded-lg border max-w-[700px] mx-auto font-serif text-[10.5px] leading-[1.45]">
      <div className="text-center mb-3">
        <h1 className="text-[18px] font-bold tracking-[1.5px] uppercase mb-0.5">
          {data.fullName}
        </h1>
        <p className="text-[10px] text-[#333]">{data.title}</p>
        <p className="text-[9px] text-[#444] mt-1">
          {contactParts.join("  |  ")}
        </p>
      </div>

      {data.summary ? (
        <Section title="Profile Summary">
          <p className="text-[10px] leading-[1.5]">{data.summary}</p>
        </Section>
      ) : null}

      {data.skillSections.map((section, si) => (
        <Section key={si} title={section.sectionTitle}>
          <div className="space-y-0.5">
            {section.skills.map((skill, i) => (
              <div key={i} className="flex gap-2">
                <span className="font-bold w-[90px] shrink-0 text-[10px]">
                  {skill.category}:
                </span>
                <span className="text-[10px]">{skill.items}</span>
              </div>
            ))}
          </div>
        </Section>
      ))}

      {data.experience.length > 0 ? (
        <Section title="Work Experience">
          {data.experience.map((exp, i) => (
            <div key={i} className="mb-3">
              <div className="flex items-start justify-between">
                <span className="font-bold text-[10.5px]">{exp.role}</span>
                <span className="text-[9.5px] text-[#333] shrink-0 ml-4">
                  {exp.startDate} – {exp.endDate}
                </span>
              </div>
              <p className="font-bold text-[10px] mb-1">
                {exp.company}
                {exp.location ? ` (${exp.location})` : ""}
              </p>
              <ul className="space-y-0.5 pl-1">
                {exp.bullets.map((bullet, j) => (
                  <li key={j} className="flex gap-1.5 text-[9.5px] leading-[1.4]">
                    <span className="shrink-0">•</span>
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Section>
      ) : null}

      {data.education.length > 0 ? (
        <Section title="Education">
          {data.education.map((edu, i) => (
            <div key={i} className="flex items-start justify-between mb-1">
              <div>
                <span className="font-bold text-[10px]">{edu.degree}</span>
                <span className="text-[10px] text-[#333] ml-1">| {edu.institution}</span>
              </div>
              {edu.year ? (
                <span className="text-[9.5px] text-[#333] shrink-0 ml-4">{edu.year}</span>
              ) : null}
            </div>
          ))}
        </Section>
      ) : null}

      {data.additionalSections?.map((section, si) => (
        <Section key={si} title={section.title}>
          <ul className="space-y-0.5 pl-1">
            {section.items.map((item, i) => (
              <li key={i} className="text-[9.5px]">• {item}</li>
            ))}
          </ul>
        </Section>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <h2 className="text-[11px] font-bold uppercase tracking-[0.8px] pb-1 border-b-[1.5px] border-[#0d7377] mb-2">
        {title}
      </h2>
      {children}
    </div>
  );
}
