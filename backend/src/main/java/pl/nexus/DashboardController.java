package pl.nexus;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DashboardController {

    record Totals(long toConfirm, long active, long doneLast30Days, Double avgHoursToComplete, long emailsToHandle,
                  long quotesWaiting, long inspectionsDue, long unsentNotifications) {}

    record TechnicianStats(String name, long done, Double avgVisitHours, long planned) {}

    record Dashboard(Totals totals, List<TechnicianStats> technicians) {}

    private final JdbcClient jdbc;

    DashboardController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/dashboard")
    Dashboard dashboard() {
        LocalDateTime now = LocalDateTime.now();
        Totals totals = jdbc.sql("""
                select
                  (select count(*) from work_order where status in ('NEW', 'PROPOSED')) as to_confirm,
                  (select count(*) from work_order where status in ('CONFIRMED', 'IN_PROGRESS')) as active,
                  (select count(*) from work_order where completed_at > :since) as done_last30_days,
                  (select (avg(extract(epoch from completed_at - created_at)) / 3600)::float8
                     from work_order where completed_at > :since) as avg_hours_to_complete,
                  (select count(*) from incoming_email where status in ('NEW', 'FAILED')) as emails_to_handle,
                  (select count(*) from quote where status = 'SENT') as quotes_waiting,
                  (select count(*) from device where next_inspection_on <= :soon) as inspections_due,
                  (select count(*) from notification where sent_at is null and created_at < :hourAgo) as unsent_notifications
                """)
                .param("since", now.minusDays(30)).param("soon", LocalDate.now().plusDays(30))
                .param("hourAgo", now.minusHours(1))
                .query(Totals.class).single();
        List<TechnicianStats> technicians = jdbc.sql("""
                select u.full_name as name,
                       count(o.id) filter (where o.completed_at > :since) as done,
                       (avg(extract(epoch from o.completed_at - o.started_at))
                            filter (where o.completed_at > :since) / 3600)::float8 as avg_visit_hours,
                       count(o.id) filter (where o.status in ('CONFIRMED', 'IN_PROGRESS')) as planned
                from app_user u left join work_order o on o.technician_id = u.id
                where u.role = 'TECHNICIAN' and u.active
                group by u.id order by done desc, u.full_name""")
                .param("since", now.minusDays(30))
                .query(TechnicianStats.class).list();
        return new Dashboard(totals, technicians);
    }
}
