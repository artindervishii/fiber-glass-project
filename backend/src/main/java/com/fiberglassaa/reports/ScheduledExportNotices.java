package com.fiberglassaa.reports;

import com.fiberglassaa.common.events.ScheduledExportFinished;
import com.fiberglassaa.identity.LoginAccount;
import com.fiberglassaa.identity.UserAccountService;
import com.fiberglassaa.mail.MailBranding;
import com.fiberglassaa.mail.MailContent;
import com.fiberglassaa.mail.MailService;
import com.fiberglassaa.mail.MailTemplates;
import com.fiberglassaa.mail.OutgoingMail;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * Tells the owner that a scheduled export finished: an in-app alert (through {@link ScheduledExportFinished}) and,
 * when mail is configured and the owner has an address, an email linking to the export history. The file is never
 * attached or linked directly.
 */
@Component
class ScheduledExportNotices {

    private static final Logger log = LoggerFactory.getLogger(ScheduledExportNotices.class);

    private final ReportScheduleRepository schedules;
    private final UserAccountService accounts;
    private final MailBranding branding;
    private final MailService mail;
    private final MailTemplates templates;
    private final ReportProperties properties;
    private final ApplicationEventPublisher events;
    private final ReportMessages messages;

    ScheduledExportNotices(ReportScheduleRepository schedules, UserAccountService accounts,
                           MailBranding branding, MailService mail, MailTemplates templates,
                           ReportProperties properties, ApplicationEventPublisher events, ReportMessages messages) {
        this.schedules = schedules;
        this.accounts = accounts;
        this.branding = branding;
        this.mail = mail;
        this.templates = templates;
        this.properties = properties;
        this.events = events;
        this.messages = messages;
    }

    /** Called in the transaction that stored the outcome; alert and email follow its commit. */
    void finished(ReportExport export, boolean ready) {
        UUID scheduleId = export.getScheduleId();
        if (scheduleId == null) {
            return;
        }
        events.publishEvent(new ScheduledExportFinished(export.getId(), export.getUserId(), export.getReport().name(),
                ready));
        if (!mail.configured()) {
            return;
        }
        LoginAccount owner = accounts.getAccount(export.getUserId());
        Optional<String> address = accounts.emailAddress(export.getUserId());
        if (!owner.enabled() || address.isEmpty()) {
            log.info("Scheduled export {} finished; no email for its owner", export.getId());
            return;
        }
        String name = schedules.findById(scheduleId).map(ReportSchedule::getName)
                .orElseGet(() -> messages.text(owner.language()).title(export.getReport()));
        MailContent content = templates.scheduledExport(branding.current(), owner.language(), owner.displayName(),
                name, ready, mail.webAdminLink(properties.historyPath()), properties.retention().toDays());
        mail.sendAfterCommit(new OutgoingMail(address.get(), content, "SCHEDULED_EXPORT", export.getId()));
    }
}
