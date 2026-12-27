package com.healthdiary.repository;

import com.healthdiary.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    long countByRole(User.Role role);

    long countByRoleAndIsActiveTrue(User.Role role);

    long countByRoleAndCreatedAtAfter(User.Role role, Instant since);

    List<User> findTop10ByRoleOrderByCreatedAtDesc(User.Role role);

    @Query("""
        SELECT u FROM User u
        WHERE u.role = :role
          AND (:search IS NULL OR :search = ''
               OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
               OR LOWER(u.email) LIKE LOWER(CONCAT('%', :search, '%')))
          AND (:active IS NULL OR u.isActive = :active)
        ORDER BY u.createdAt DESC
        """)
    Page<User> searchByRole(
            @Param("role") User.Role role,
            @Param("search") String search,
            @Param("active") Boolean active,
            Pageable pageable
    );
}
