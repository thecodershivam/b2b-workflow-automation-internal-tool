import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { OnboardingData } from "@/hooks/useOnboarding";
import { User, Mail, Phone, MessageCircle, MapPin, Linkedin } from "lucide-react";

interface StepAboutYouProps {
  data: OnboardingData;
  onChange: (updates: Partial<OnboardingData>) => void;
  errors: Record<string, string>;
}

export function StepAboutYou({ data, onChange, errors }: StepAboutYouProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl md:text-3xl text-slate-900 mb-1">
          Let's get to know you
        </h2>
        <p className="text-sm text-slate-500">
          Basic details so your CSM can personalize your job hunt.
        </p>
      </div>

      <div className="space-y-4">
        {/* Full Name */}
        <div className="space-y-1.5">
          <Label htmlFor="fullName" className="text-slate-700 flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            Full name <span className="text-red-400">*</span>
          </Label>
          <Input
            id="fullName"
            placeholder="e.g. Priya Sharma"
            value={data.fullName}
            onChange={(e) => onChange({ fullName: e.target.value })}
            className={`min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500 ${errors.fullName ? "border-red-300 focus-visible:ring-red-400" : ""}`}
          />
          {errors.fullName ? (
            <p className="text-xs text-red-500 mt-1">{errors.fullName}</p>
          ) : null}
        </div>

        {/* Email */}
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-slate-700 flex items-center gap-1.5">
            <Mail className="h-3.5 w-3.5" />
            Email address <span className="text-red-400">*</span>
          </Label>
          <Input
            id="email"
            type="email"
            placeholder="candidate@example.com"
            value={data.email}
            onChange={(e) => onChange({ email: e.target.value })}
            className={`min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500 ${errors.email ? "border-red-300 focus-visible:ring-red-400" : ""}`}
          />
          {errors.email ? (
            <p className="text-xs text-red-500 mt-1">{errors.email}</p>
          ) : null}
        </div>

        {/* Phone + WhatsApp row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="phone" className="text-slate-700 flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" />
              Phone
            </Label>
            <Input
              id="phone"
              type="tel"
              placeholder="+91 98765 43210"
              value={data.phone ?? ""}
              onChange={(e) => onChange({ phone: e.target.value })}
              className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="whatsapp" className="text-slate-700 flex items-center gap-1.5">
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </Label>
            <Input
              id="whatsapp"
              type="tel"
              placeholder="Same as phone, or different"
              value={data.whatsapp ?? ""}
              onChange={(e) => onChange({ whatsapp: e.target.value })}
              className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
            />
          </div>
        </div>

        {/* Location */}
        <div className="space-y-1.5">
          <Label htmlFor="location" className="text-slate-700 flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5" />
            City / Location
          </Label>
          <Input
            id="location"
            placeholder="e.g. Bangalore, India"
            value={data.location ?? ""}
            onChange={(e) => onChange({ location: e.target.value })}
            className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
          />
        </div>

        {/* LinkedIn */}
        <div className="space-y-1.5">
          <Label htmlFor="linkedinUrl" className="text-slate-700 flex items-center gap-1.5">
            <Linkedin className="h-3.5 w-3.5" />
            LinkedIn URL
          </Label>
          <Input
            id="linkedinUrl"
            placeholder="https://linkedin.com/in/your-profile"
            value={data.linkedinUrl ?? ""}
            onChange={(e) => onChange({ linkedinUrl: e.target.value })}
            className="min-h-[44px] bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus-visible:ring-blue-500"
          />
        </div>
      </div>
    </div>
  );
}
