package com.healthdiary.service;

import com.healthdiary.entity.ActivityLog;
import com.healthdiary.entity.User;
import com.healthdiary.repository.ActivityLogRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ActivityLogService {

    private final ActivityLogRepository activityLogRepository;

    public ActivityLogService(ActivityLogRepository activityLogRepository) {
        this.activityLogRepository = activityLogRepository;
    }

    @Transactional
    public void record(User user, String action, String category, String description) {
        ActivityLog entry = new ActivityLog();
        entry.setUser(user);
        entry.setAction(truncate(action, 80));
        entry.setCategory(truncate(category, 40));
        entry.setDescription(truncate(description, 400));
        activityLogRepository.save(entry);
    }

    private String truncate(String value, int maxLength) {
        if (value == null) return "";
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
