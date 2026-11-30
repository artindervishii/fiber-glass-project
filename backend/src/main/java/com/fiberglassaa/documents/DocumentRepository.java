package com.fiberglassaa.documents;

import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

interface DocumentRepository extends JpaRepository<Document, UUID> {

    List<Document> findAllByIdIn(Collection<UUID> ids);
}
