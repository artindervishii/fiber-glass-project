package com.fiberglassaa.briefings;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface BriefingAttachmentRepository extends JpaRepository<BriefingAttachment, UUID> {
}
