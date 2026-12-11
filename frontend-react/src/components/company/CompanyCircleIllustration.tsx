import React from "react";
import { Building2, Briefcase, Code2, Globe, Sparkles, Users } from "lucide-react";

export interface CompanyCardData {
  name: string;
  category: "Product Based" | "Service Based" | "Fintech" | "Startups";
  iconType: "microsoft" | "paypal" | "zscaler" | "jpmorgan" | "google" | "accolite" | "amazon" | "apple" | "meta" | "default" | string;
  logoUrl?: string;
}

export function CompanyCircleIllustration({
  iconType,
  name,
  logoUrl,
}: {
  iconType: string;
  name: string;
  logoUrl?: string;
}) {
  return (
    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#0066cc] flex items-center justify-center shadow-lg border-2 border-white/40 text-text-inverse relative overflow-hidden">
      {logoUrl ? (
        <div className="w-full h-full flex items-center justify-center bg-surface p-2">
          <img
            src={logoUrl}
            alt={name}
            loading="lazy"
            className="w-full h-full object-contain"
            onError={(e) => {
              (e.target as HTMLElement).style.display = "none";
            }}
          />
        </div>
      ) : iconType === "microsoft" || name.toLowerCase().includes("microsoft") ? (
        <div className="grid grid-cols-2 gap-1 w-8 h-8 sm:w-10 sm:h-10 rotate-3">
          <div className="bg-[#f25022] rounded-sm shadow-sm" />
          <div className="bg-[#7fba00] rounded-sm shadow-sm" />
          <div className="bg-[#00a4ef] rounded-sm shadow-sm" />
          <div className="bg-[#ffb900] rounded-sm shadow-sm" />
        </div>
      ) : iconType === "paypal" || name.toLowerCase().includes("paypal") ? (
        <div className="flex flex-col items-center justify-center">
          <Users className="w-8 h-8 sm:w-9 sm:h-9 text-amber-200" />
          <div className="text-[9px] font-bold bg-surface/20 px-1.5 py-0.5 rounded mt-0.5">Tie</div>
        </div>
      ) : iconType === "zscaler" || name.toLowerCase().includes("zscaler") ? (
        <div className="flex flex-col items-center justify-center">
          <Sparkles className="w-8 h-8 sm:w-10 sm:h-10 text-yellow-300 animate-pulse" />
          <div className="text-[8px] font-bold bg-surface/20 px-1.5 py-0.5 rounded mt-0.5">Speed</div>
        </div>
      ) : iconType === "jpmorgan" || name.toLowerCase().includes("jp morgan") || name.toLowerCase().includes("jpmorgan") ? (
        <div className="flex flex-col items-center justify-center">
          <Briefcase className="w-8 h-8 sm:w-9 sm:h-9 text-blue-300" />
          <div className="text-[8px] font-bold bg-surface/20 px-1.5 py-0.5 rounded mt-0.5">Finance</div>
        </div>
      ) : iconType === "google" || name.toLowerCase().includes("google") ? (
        <div className="flex flex-col items-center justify-center">
          <Globe className="w-8 h-8 sm:w-10 sm:h-10 text-amber-300" />
          <div className="text-[8px] font-bold bg-surface/20 px-1.5 py-0.5 rounded mt-0.5">Cloud</div>
        </div>
      ) : iconType === "accolite" || name.toLowerCase().includes("accolite") ? (
        <div className="flex flex-col items-center justify-center">
          <Code2 className="w-8 h-8 sm:w-9 sm:h-9 text-purple-300" />
          <div className="text-[8px] font-bold bg-surface/20 px-1.5 py-0.5 rounded mt-0.5">Tech</div>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center">
          <Building2 className="w-8 h-8 sm:w-9 sm:h-9 text-sky-200" />
          <span className="text-[10px] font-bold mt-0.5 truncate max-w-[48px]">{name.slice(0, 4)}</span>
        </div>
      )}
    </div>
  );
}
