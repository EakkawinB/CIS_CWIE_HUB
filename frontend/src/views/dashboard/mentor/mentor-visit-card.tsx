'use client'

// The advisor's visits to the mentor's students: when and where, never the report (R40).
import { useState } from 'react'

import { DashboardPanel, DashboardPanelTitle } from '@/components/dashboard/dashboard-primitives'
import { useLanguage } from '@/lib/language-context'
import { visitsApi, type Visit } from '@/src/services/visits-api'

import { LoadNotice, useLoaded } from '../document-tools'
import { Place, VisitBadge, momentDay, visitText, visitTime } from '../visit-shared'

export function MentorVisitCard() {
  const { language } = useLanguage()
  const label = visitText(language)
  const { data, failed, reload } = useLoaded(visitsApi.mentorVisits)
  const [now] = useState(() => Date.now())

  if (!failed && !data?.length) return null

  const row = (roundNo: number, visit: Visit | null) => {
    const done = visit?.status === 'completed'
    return (
      <li key={roundNo} className="flex items-start justify-between gap-2 border-t border-border py-2">
        <p className="min-w-0">
          {label.round(roundNo)}
          {visit ? ` · ${done ? momentDay(visit.visit_at, language) : visitTime(visit.visit_at, language)}` : ''}
          {visit && !done ? (
            <span className="block">
              <Place value={visit.location} />
            </span>
          ) : null}
        </p>
        <VisitBadge visit={visit} now={now} language={language} />
      </li>
    )
  }

  return (
    <div id="mentor-visit-card">
      <DashboardPanel>
        <DashboardPanelTitle title={language === 'th' ? 'การนิเทศของอาจารย์' : "Advisor's visits"} />
        {!data ? (
          <LoadNotice failed={failed} onRetry={reload} />
        ) : (
          data.map((student) => (
            <div key={student.internship_id} className="mt-3 text-sm first:mt-0">
              <p className="mb-1 font-semibold">
                {[student.student_name, student.advisor_name].filter(Boolean).join(' · ')}
              </p>
              <ul>{student.rounds.map((item) => row(item.round_no, item.visit))}</ul>
            </div>
          ))
        )}
      </DashboardPanel>
    </div>
  )
}
