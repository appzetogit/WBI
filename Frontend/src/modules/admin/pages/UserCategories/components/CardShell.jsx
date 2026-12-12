import React from "react";

const CardShell = ({
  icon: Icon,
  title,
  subtitle,
  children,
  className = "",
  bodyClassName = "",
  noHeader = false,
}) => {
  const rootClasses = [
    "rounded-xl shadow-sm border border-gray-200",
    className || "bg-white p-4",
  ]
    .filter(Boolean)
    .join(" ");

  const showHeader = !noHeader && (Icon || title);

  return (
    <div className={rootClasses}>
      {showHeader ? (
        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-100">
          {Icon ? <Icon className="w-4 h-4 shrink-0 text-gray-400" /> : null}
          <div className="flex-1 min-w-0">
            {title ? (
              <div className="text-sm font-bold text-gray-900 leading-tight">{title}</div>
            ) : null}
            {subtitle ? (
              <div className="text-xs text-gray-500 mt-0.5">
                {subtitle}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className={`space-y-4 ${bodyClassName}`.trim()}>{children}</div>
    </div>
  );
};

export default CardShell;
