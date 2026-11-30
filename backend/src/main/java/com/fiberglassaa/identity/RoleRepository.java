package com.fiberglassaa.identity;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface RoleRepository extends JpaRepository<Role, UUID> {

    /** Every (role code, permission code) pair. */
    @Query("select r.code, p.code from Role r join r.permissions p")
    List<Object[]> findAllRolePermissionCodes();

    @EntityGraph(attributePaths = "permissions")
    @Query("select r from Role r order by r.system desc, r.code")
    List<Role> findAllWithPermissions();

    List<Role> findByCodeIn(Collection<String> codes);

    Optional<Role> findByCode(String code);

    boolean existsByCode(String code);
}
