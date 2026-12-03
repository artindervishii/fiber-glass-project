package com.fiberglassaa.organization;

import com.fiberglassaa.organization.api.CompanyLogoResponse;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface CompanyLogoRepository extends JpaRepository<CompanyLogo, Short> {

    /** The logo's details without loading the image. */
    @Query("""
            select new com.fiberglassaa.organization.api.CompanyLogoResponse(
                l.contentType, l.width, l.height, l.sizeBytes, l.updatedAt)
            from CompanyLogo l""")
    Optional<CompanyLogoResponse> findDetails();
}
