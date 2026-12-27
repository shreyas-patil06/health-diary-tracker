package com.healthdiary.repository;

import com.healthdiary.entity.ActivityLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, Long> {

    List<ActivityLog> findTop15ByUserIdOrderByCreatedAtDesc(Long userId);

    List<ActivityLog> findTop20ByOrderByCreatedAtDesc();

    Page<ActivityLog> findByUserIdOrderByCreatedAtDesc(Long userId, Pageable pageable);
}
