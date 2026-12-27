package com.healthdiary.repository;

import com.healthdiary.entity.VitalSign;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface VitalSignRepository extends JpaRepository<VitalSign, Long> {

    Optional<VitalSign> findByIdAndUserId(Long id, Long userId);

    List<VitalSign> findByUserIdOrderByMeasuredAtDesc(Long userId);

    List<VitalSign> findTop5ByUserIdOrderByMeasuredAtDesc(Long userId);

    Optional<VitalSign> findFirstByUserIdAndTypeOrderByMeasuredAtDesc(Long userId, VitalSign.VitalType type);

    List<VitalSign> findByUserIdAndMeasuredAtBetweenOrderByMeasuredAtAsc(
            Long userId, LocalDateTime start, LocalDateTime end
    );

    List<VitalSign> findByUserIdAndTypeAndMeasuredAtBetweenOrderByMeasuredAtAsc(
            Long userId, VitalSign.VitalType type, LocalDateTime start, LocalDateTime end
    );

    long countByUserId(Long userId);

    long countByUserIdAndMeasuredAtAfter(Long userId, LocalDateTime since);

    @Query("""
        SELECT v FROM VitalSign v
        WHERE v.user.id = :userId
          AND (:type IS NULL OR v.type = :type)
          AND (:from IS NULL OR v.measuredAt >= :from)
          AND (:to IS NULL OR v.measuredAt <= :to)
          AND (:search IS NULL OR :search = ''
               OR LOWER(v.notes) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY v.measuredAt DESC
        """)
    Page<VitalSign> searchForUser(
            @Param("userId") Long userId,
            @Param("type") VitalSign.VitalType type,
            @Param("from") LocalDateTime from,
            @Param("to") LocalDateTime to,
            @Param("search") String search,
            Pageable pageable
    );
}
