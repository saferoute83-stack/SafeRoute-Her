import React, { useState } from 'react';
import { CommunityAlert, ScreenType } from '../types';

interface CommunityAlertsProps {
  alerts: CommunityAlert[];
  onOpenReportModal: () => void;
  onNavigate: (screen: ScreenType) => void;
}

export const CommunityAlerts: React.FC<CommunityAlertsProps> = ({
  alerts,
  onOpenReportModal,
  onNavigate
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  const categories = ['All', 'Harassment', 'Suspicious Activity', 'Poor Lighting', 'Road Obstruction'];

  const filteredAlerts = alerts.filter((alert) => {
    if (selectedCategory === 'All') return true;
    return alert.category.toLowerCase() === selectedCategory.toLowerCase();
  });

  return (
    <div className="flex-grow py-8 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto w-full pb-28">
      {/* Title Section matching Screen 8 */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Community Alerts</h1>
          <p className="text-sm text-slate-500 mt-1">Real-time safety updates reported by verified travelers nearby.</p>
        </div>
        <button
          type="button"
          onClick={onOpenReportModal}
          className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A3D2A] hover:bg-[#072F20] text-white text-xs sm:text-sm font-semibold shadow-xs transition"
        >
          <span>+ Report Incident</span>
        </button>
      </div>

      {/* Category Filter Tabs matching Screen 8 */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-2 mb-6 no-scrollbar" data-purpose="alert-categories">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition shrink-0 ${
              selectedCategory === cat
                ? 'bg-[#0A3D2A] text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Alerts Feed List */}
      <div className="space-y-3.5" data-purpose="alerts-feed">
        {filteredAlerts.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-slate-500">
            No incidents reported under "{selectedCategory}". You can be the first to report!
          </div>
        ) : (
          filteredAlerts.map((alert) => {
            const isHigh = alert.risk_level === 'High Risk';
            const isMed = alert.risk_level === 'Medium Risk';

            return (
              <article
                key={alert.id}
                className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 custom-shadow flex items-center justify-between hover:border-slate-300 transition-shadow"
              >
                <div className="flex items-center gap-4">
                  {/* Icon Badge */}
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 border ${
                      isHigh
                        ? 'bg-red-50 text-red-500 border-red-100'
                        : isMed
                        ? 'bg-amber-50 text-amber-500 border-amber-100'
                        : 'bg-emerald-50 text-emerald-600 border-emerald-100'
                    }`}
                  >
                    {isHigh ? (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                      </svg>
                    ) : isMed ? (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
                      </svg>
                    )}
                  </div>

                  {/* Incident Details */}
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 leading-tight">{alert.title}</h2>
                    <div className="flex flex-wrap items-center gap-y-1 gap-x-2 mt-1 text-xs sm:text-sm text-slate-500">
                      <span className="font-medium text-slate-600">{alert.location_name}</span>
                      <span className="text-slate-300">•</span>
                      <span>{alert.time_ago || 'Recent'}</span>
                      <span className="text-slate-300">•</span>
                      {/* Verified Badge */}
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                        <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 20 20">
                          <path clipRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" fillRule="evenodd"></path>
                        </svg>
                        Verified
                      </span>
                    </div>
                  </div>
                </div>

                {/* Risk Tag Badge */}
                <span
                  className={`px-3.5 py-1 text-xs font-semibold rounded-full border ${
                    isHigh
                      ? 'bg-red-50 text-red-600 border-red-200'
                      : isMed
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {alert.risk_level}
                </span>
              </article>
            );
          })
        )}
      </div>

      {/* Action CTA Button matching Screen 8 */}
      <div className="mt-8 pt-2" data-purpose="report-action-container">
        <button
          type="button"
          onClick={onOpenReportModal}
          className="w-full py-3.5 px-6 rounded-xl bg-[#0A3D2A] hover:bg-[#072F20] text-white text-base font-medium shadow-md transition-all duration-150 flex items-center justify-center gap-2 focus:ring-4 focus:ring-emerald-200"
        >
          <svg className="w-5 h-5 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path d="M12 4v16m8-8H4" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2"></path>
          </svg>
          <span>Report an Incident</span>
        </button>
      </div>
    </div>
  );
};
