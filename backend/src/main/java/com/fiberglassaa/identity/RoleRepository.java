package com.fiberglassaa.identity;

import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface RoleRepository extends JpaRepository<Role, UUID> {

    /** Every (role code, permission code) pair. */
    @Query("select r.code, p.code from Role r join r.permissions p")
    List<Object[]> findAllRolePermissionCodes();
}
