package com.healthdiary.repository;

import com.healthdiary.entity.Medication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface MedicationRepository extends JpaRepository<Medication, Long> {

    Optional<Medication> findByIdAndUserId(Long id, Long userId);

    List<Medication> findByUserIdOrderByIsActiveDescNameAsc(Long userId);

    List<Medication> findByUserIdAndIsActiveTrueOrderByNameAsc(Long userId);

    long countByUserId(Long userId);

    long countByUserIdAndIsActiveTrue(Long userId);

    @Query("""
        SELECT m FROM Medication m
        WHERE m.user.id = :userId
          AND (:active IS NULL OR m.isActive = :active)
          AND (:category IS NULL OR :category = '' OR LOWER(m.category) = LOWER(:category))
          AND (:search IS NULL OR :search = ''
               OR LOWER(m.name) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(m.category) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(m.notes) LIKE LOWER(CONCAT('%', :search, '%')))
        ORDER BY m.isActive DESC, m.name ASC
        """)
    List<Medication> searchForUser(
            @Param("userId") Long userId,
            @Param("active") Boolean active,
            @Param("category") String category,
            @Param("search") String search
    );
}
