import { useId } from "react";

interface FarmAiLogoProps {
  size?: "sm" | "md" | "lg";
  variant?: "brand" | "avatar";
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<FarmAiLogoProps["size"]>, string> = {
  sm: "w-7 h-7",
  md: "w-8 h-8",
  lg: "w-11 h-11",
};

export function FarmAiLogo({
  size = "md",
  variant = "brand",
  className = "",
}: FarmAiLogoProps) {
  const isAvatar = variant === "avatar";
  const gradId = useId();

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${
        isAvatar
          ? "rounded-full border border-[#E5E5E5] bg-white"
          : "rounded-[10px] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
      } ${className}`}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        {!isAvatar && (
          <>
            <defs>
              <linearGradient
                id={gradId}
                x1="3"
                y1="2"
                x2="33"
                y2="34"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#0D4F3C" />
                <stop offset="55%" stopColor="#10A37F" />
                <stop offset="100%" stopColor="#0A7C60" />
              </linearGradient>
            </defs>
            <rect width="36" height="36" rx="10" fill={`url(#${gradId})`} />
          </>
        )}

        {/* Stylized geometric twin leaves rising from central stem */}
        <path
          d="M18 25.5V15.5"
          stroke={isAvatar ? "#0D4F3C" : "#FFFFFF"}
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <path
          d="M18 20.5C13.5 20.5 10.5 17.6 10.5 13.2C14.8 13.2 18 16 18 20.5Z"
          fill={isAvatar ? "#10A37F" : "#FFFFFF"}
        />
        <path
          d="M18 18.2C22.2 18.2 25.5 15.2 25.5 11.2C21.2 11.2 18 13.8 18 18.2Z"
          fill={isAvatar ? "#0D4F3C" : "#D1FAE5"}
        />

        {/* Curved terraced farmland horizon lines */}
        <path
          d="M9.5 26.2C12.2 24.7 15 24.1 18 24.1C21 24.1 23.8 24.7 26.5 26.2"
          stroke={isAvatar ? "#10A37F" : "#FFFFFF"}
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M12.5 29C14.3 28.2 16.1 27.8 18 27.8C19.9 27.8 21.7 28.2 23.5 29"
          stroke={isAvatar ? "#0D4F3C" : "#A7F3D0"}
          strokeWidth="1.7"
          strokeLinecap="round"
        />

        {/* 4-point AI spark crowning the sprout */}
        <path
          d="M18 5.2L19 8.2L22 9.2L19 10.2L18 13.2L17 10.2L14 9.2L17 8.2L18 5.2Z"
          fill={isAvatar ? "#10A37F" : "#FFFFFF"}
        />
      </svg>
    </span>
  );
}
