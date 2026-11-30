package com.fiberglassaa.notifications;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

interface PushDeviceRepository extends JpaRepository<PushDevice, UUID> {

    Optional<PushDevice> findByDeviceId(String deviceId);

    List<PushDevice> findByEmployeeIdInAndPushTokenIsNotNull(Collection<UUID> employeeIds);

    /** Removes the token from every registration of another device (e.g. after an app reinstall). */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PushDevice d where d.pushToken = :token and d.deviceId <> :deviceId")
    int deleteOtherRegistrationsOfToken(@Param("token") String token, @Param("deviceId") String deviceId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PushDevice d where d.userId = :userId and d.deviceId = :deviceId")
    int deleteByUserAndDevice(@Param("userId") UUID userId, @Param("deviceId") String deviceId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PushDevice d where d.userId = :userId")
    int deleteAllOfUser(@Param("userId") UUID userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from PushDevice d where d.id in :ids")
    int deleteByIds(@Param("ids") Collection<UUID> ids);
}
