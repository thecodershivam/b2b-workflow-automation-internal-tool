import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
} from "@react-pdf/renderer";
import type { StructuredCv } from "@/types";

// Use Times-Roman: a built-in PDF standard serif. No network fetch, so the
// renderer can't fail on a 404. Google Fonts gstatic URLs rotate file paths
// without notice and break Font.register.
const SERIF = "Times-Roman";
const SERIF_BOLD = "Times-Bold";

const NAVY = "#1a1a2e";
const TEAL = "#0d7377";

const s = StyleSheet.create({
  page: {
    fontFamily: SERIF,
    fontSize: 10,
    color: NAVY,
    paddingTop: 36,
    paddingBottom: 36,
    paddingHorizontal: 48,
    lineHeight: 1.35,
  },
  name: {
    fontSize: 18,
    fontFamily: SERIF_BOLD,
    textAlign: "center",
    letterSpacing: 1.5,
    textTransform: "uppercase",
    marginBottom: 2,
  },
  title: {
    fontSize: 10,
    textAlign: "center",
    color: "#333",
    marginBottom: 4,
  },
  contactRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
    fontSize: 9,
    color: "#444",
    marginBottom: 14,
  },
  contactSep: {
    color: "#999",
    marginHorizontal: 4,
  },
  sectionHeader: {
    fontSize: 11,
    fontFamily: SERIF_BOLD,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginTop: 10,
    marginBottom: 2,
    paddingBottom: 3,
    borderBottomWidth: 1.5,
    borderBottomColor: TEAL,
  },
  summary: {
    fontSize: 10,
    lineHeight: 1.45,
    marginBottom: 2,
    marginTop: 4,
  },
  skillRow: {
    flexDirection: "row",
    marginBottom: 2,
    marginTop: 1,
  },
  skillCategory: {
    fontFamily: SERIF_BOLD,
    width: 90,
    fontSize: 10,
  },
  skillItems: {
    flex: 1,
    fontSize: 10,
  },
  expHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 8,
    marginBottom: 1,
  },
  expRole: {
    fontSize: 10.5,
    fontFamily: SERIF_BOLD,
  },
  expDates: {
    fontSize: 9.5,
    color: "#333",
  },
  expCompany: {
    fontSize: 10,
    fontFamily: SERIF_BOLD,
    marginBottom: 3,
  },
  bullet: {
    flexDirection: "row",
    marginBottom: 2,
    paddingLeft: 4,
  },
  bulletDot: {
    width: 10,
    fontSize: 10,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.5,
    lineHeight: 1.4,
  },
  eduRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 4,
    marginBottom: 1,
  },
  eduDegree: {
    fontSize: 10,
    fontFamily: SERIF_BOLD,
  },
  eduInstitution: {
    fontSize: 10,
    color: "#333",
  },
  eduYear: {
    fontSize: 9.5,
    color: "#333",
  },
  certItem: {
    fontSize: 9.5,
    marginTop: 2,
    paddingLeft: 4,
  },
});

export function HarvardCvDocument({ data }: { data: StructuredCv }) {
  const contact = data.contact ?? {};
  const skillSections = data.skillSections ?? [];
  const experience = data.experience ?? [];
  const education = data.education ?? [];
  const additionalSections = data.additionalSections ?? [];

  const contactParts: string[] = [];
  if (contact.phone) contactParts.push(String(contact.phone));
  if (contact.email) contactParts.push(String(contact.email));
  if (contact.linkedin) contactParts.push(String(contact.linkedin));
  if (contact.location) contactParts.push(String(contact.location));

  return (
    <Document>
      <Page size="A4" style={s.page}>
        <Text style={s.name}>{data.fullName ?? ""}</Text>
        <Text style={s.title}>{data.title ?? ""}</Text>

        <View style={s.contactRow}>
          {contactParts.map((part, i) => (
            <View key={i} style={{ flexDirection: "row" }}>
              {i > 0 ? <Text style={s.contactSep}>|</Text> : null}
              <Text>{part}</Text>
            </View>
          ))}
        </View>

        {data.summary ? (
          <>
            <Text style={s.sectionHeader}>Profile Summary</Text>
            <Text style={s.summary}>{String(data.summary)}</Text>
          </>
        ) : null}

        {skillSections.map((section, si) => (
          <View key={si}>
            <Text style={s.sectionHeader}>{section.sectionTitle ?? "Skills"}</Text>
            {(section.skills ?? []).map((skill, i) => (
              <View key={i} style={s.skillRow}>
                <Text style={s.skillCategory}>{String(skill.category ?? "")}:</Text>
                <Text style={s.skillItems}>{String(skill.items ?? "")}</Text>
              </View>
            ))}
          </View>
        ))}

        {experience.length > 0 ? (
          <>
            <Text style={s.sectionHeader}>Work Experience</Text>
            {experience.map((exp, i) => (
              <View key={i} wrap={false}>
                <View style={s.expHeader}>
                  <Text style={s.expRole}>{String(exp.role ?? "")}</Text>
                  <Text style={s.expDates}>
                    {String(exp.startDate ?? "")} – {String(exp.endDate ?? "")}
                  </Text>
                </View>
                <Text style={s.expCompany}>
                  {String(exp.company ?? "")}
                  {exp.location ? ` (${exp.location})` : ""}
                </Text>
                {(exp.bullets ?? []).map((bullet, j) => (
                  <View key={j} style={s.bullet}>
                    <Text style={s.bulletDot}>•</Text>
                    <Text style={s.bulletText}>{String(bullet ?? "")}</Text>
                  </View>
                ))}
              </View>
            ))}
          </>
        ) : null}

        {education.length > 0 ? (
          <>
            <Text style={s.sectionHeader}>Education</Text>
            {education.map((edu, i) => (
              <View key={i} style={s.eduRow}>
                <View>
                  <Text style={s.eduDegree}>{String(edu.degree ?? "")}</Text>
                  <Text style={s.eduInstitution}>{String(edu.institution ?? "")}</Text>
                </View>
                {edu.year ? <Text style={s.eduYear}>{String(edu.year)}</Text> : null}
              </View>
            ))}
          </>
        ) : null}

        {additionalSections.map((section, si) => (
          <View key={si}>
            <Text style={s.sectionHeader}>{String(section.title ?? "")}</Text>
            {(section.items ?? []).map((item, i) => (
              <Text key={i} style={s.certItem}>
                • {String(item ?? "")}
              </Text>
            ))}
          </View>
        ))}
      </Page>
    </Document>
  );
}
