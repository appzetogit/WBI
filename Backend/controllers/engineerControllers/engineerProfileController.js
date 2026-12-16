const mongoose = require('mongoose');
const Engineer = require('../../models/Engineer');
const { validationResult } = require('express-validator');
const cloudinaryService = require('../../services/cloudinaryService');

/**
 * Get engineer profile
 */
const getProfile = async (req, res) => {
  try {
    const engineerId = req.user.id;

    const engineer = await Engineer.findById(engineerId).select('-password -__v');

    if (!engineer) {
      return res.status(404).json({
        success: false,
        message: 'Engineer not found'
      });
    }

    res.status(200).json({
      success: true,
      engineer: {
        id: engineer._id,
        name: engineer.name,
        email: engineer.email,
        phone: engineer.phone,
        serviceCategories: engineer.serviceCategories || [],
        serviceCategory: engineer.serviceCategories?.[0] || '', // Legacy support
        subServices: engineer.subServices || [],
        skills: engineer.skills || [],
        secondarySkills: engineer.secondarySkills || [],
        address: engineer.address || null,
        rating: engineer.rating || 0,
        totalJobs: engineer.totalJobs || 0,
        completedJobs: engineer.completedJobs || 0,
        status: engineer.status,
        profilePhoto: engineer.profilePhoto || null,
        settings: engineer.settings || { notifications: true, language: 'en' },
        isPhoneVerified: engineer.isPhoneVerified || false,
        isEmailVerified: engineer.isEmailVerified || false,
        bankDetails: engineer.bankDetails || {},
        documents: engineer.documents || {},
        workLocations: engineer.workLocations || {},
        defaultRadiusKm: await (require('../../services/partnerPhoneOtp.service').getPlatformDefaultRadiusKm()),
        customFields: engineer.customFields || {},
        experience: engineer.experience || '',
        experienceLevel: engineer.experienceLevel || '',
        totalExperienceYears: engineer.totalExperienceYears || 0,
        engineerDetails: engineer.engineerDetails || {},
        createdAt: engineer.createdAt,
        updatedAt: engineer.updatedAt
      }
    });
  } catch (error) {
    console.error('Get engineer profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile. Please try again.'
    });
  }
};

/**
 * Update engineer profile
 */
const updateProfile = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const engineerId = req.user.id;
    const { 
      name, serviceCategories, serviceCategory, subServices, skills, secondarySkills, address, status, profilePhoto,
      dob, gender, bankDetails, documents, workLocations, uploadedDocuments, aadhar,
      experience, qualification, specialization, experienceLevel, totalExperienceYears, engineerDetails
    } = req.body;

    const engineer = await Engineer.findById(engineerId);

    if (!engineer) {
      return res.status(404).json({
        success: false,
        message: 'Engineer not found'
      });
    }

    // Update fields
    if (name) engineer.name = name.trim();
    if (req.body.email) {
      engineer.email = req.body.email.trim();
    } else if (req.body.email === '') {
      engineer.email = undefined;
    }
    if (req.body.phone) {
      engineer.phone = req.body.phone.trim();
    }

    // Handle categories: prefer array, fallback to single legacy string
    if (serviceCategories && Array.isArray(serviceCategories)) {
      engineer.serviceCategories = serviceCategories;
    } else if (serviceCategory) {
      engineer.serviceCategories = [serviceCategory.trim()];
    }

    if (subServices && Array.isArray(subServices)) {
      engineer.subServices = subServices;
    }

    if (skills && Array.isArray(skills)) engineer.skills = skills;
    if (secondarySkills && Array.isArray(secondarySkills)) engineer.secondarySkills = secondarySkills;
    if (address) {
      engineer.address = {
        addressLine1: address.addressLine1 || engineer.address?.addressLine1 || '',
        addressLine2: address.addressLine2 || engineer.address?.addressLine2 || '',
        city: address.city || engineer.address?.city || '',
        state: address.state || engineer.address?.state || '',
        pincode: address.pincode || engineer.address?.pincode || '',
        landmark: address.landmark || engineer.address?.landmark || '',
        fullAddress: address.fullAddress || engineer.address?.fullAddress || ''
      };
    }
    if (status) engineer.status = status;
    if (profilePhoto !== undefined) {
      if (profilePhoto && profilePhoto.startsWith('data:')) {
        const uploadRes = await cloudinaryService.uploadFile(profilePhoto, { folder: 'engineers/profiles' });
        if (uploadRes.success) {
          engineer.profilePhoto = uploadRes.url;
        }
      } else {
        engineer.profilePhoto = profilePhoto;
      }
    }

    if (dob !== undefined) engineer.dob = dob;
    if (gender !== undefined) engineer.gender = gender;
    
    if (bankDetails) {
      engineer.bankDetails = { ...engineer.bankDetails, ...bankDetails };
    }
    
    if (documents) {
      engineer.documents = { ...engineer.documents, ...documents };
    }
    
    if (workLocations) {
      const currentWL = engineer.workLocations?.toObject ? engineer.workLocations.toObject() : (engineer.workLocations || {});
      const nextWL = { ...currentWL, ...workLocations };
      if (workLocations.useDefaultRadius === true) {
        const { getPlatformDefaultRadiusKm } = require('../../services/partnerPhoneOtp.service');
        nextWL.useDefaultRadius = true;
        nextWL.serviceRadius = await getPlatformDefaultRadiusKm();
      } else if (workLocations.useDefaultRadius === false || workLocations.serviceRadius !== undefined) {
        nextWL.useDefaultRadius = false;
        nextWL.serviceRadius = Math.min(200, Math.max(1, Number(workLocations.serviceRadius) || currentWL.serviceRadius || 10));
      }
      engineer.workLocations = nextWL;
    }
    
    if (uploadedDocuments) {
      engineer.uploadedDocuments = { ...engineer.uploadedDocuments, ...uploadedDocuments };
    }
    
    if (aadhar) {
      engineer.aadhar = { ...engineer.aadhar, ...aadhar };
    }

    if (experience !== undefined) engineer.experience = experience;
    if (experienceLevel !== undefined) engineer.experienceLevel = experienceLevel;
    if (totalExperienceYears !== undefined) engineer.totalExperienceYears = totalExperienceYears;
    if (qualification !== undefined) engineer.qualification = qualification;
    if (specialization !== undefined) engineer.specialization = specialization;

    if (engineerDetails) {
      engineer.engineerDetails = {
        ...engineer.engineerDetails,
        ...engineerDetails
      };
    }

    if (req.body.customFields) {
      let currentCustomFields = {};
      if (engineer.customFields) {
        currentCustomFields = engineer.customFields instanceof Map 
          ? Object.fromEntries(engineer.customFields) 
          : engineer.customFields;
      }
      engineer.customFields = { ...currentCustomFields, ...req.body.customFields };
    }

    if (req.body.settings) {
      const prevPrefs = engineer.settings?.notificationPreferences || {};
      const incomingPrefs = req.body.settings.notificationPreferences || {};
      engineer.settings = {
        notifications: req.body.settings.notifications !== undefined ? req.body.settings.notifications : (engineer.settings?.notifications ?? true),
        soundAlerts: req.body.settings.soundAlerts !== undefined ? req.body.settings.soundAlerts : (engineer.settings?.soundAlerts ?? true),
        language: req.body.settings.language || engineer.settings?.language || 'en',
        notificationPreferences: {
          jobs: incomingPrefs.jobs !== undefined ? incomingPrefs.jobs : (prevPrefs.jobs ?? true),
          workUpdates: incomingPrefs.workUpdates !== undefined ? incomingPrefs.workUpdates : (prevPrefs.workUpdates ?? true),
          payments: incomingPrefs.payments !== undefined ? incomingPrefs.payments : (prevPrefs.payments ?? true),
          account: incomingPrefs.account !== undefined ? incomingPrefs.account : (prevPrefs.account ?? true)
        }
      };
    }

    const profileChangeList = require('../../services/notification/profileChangeNotice').profileChanges(engineer);
    await engineer.save();
    {
      const notice = require('../../services/notification/profileChangeNotice');
      if (profileChangeList.includes('Bank details')) {
        const b = engineer.bankDetails || {};
        notice.notifyBankChange({ role: 'engineer', id: engineer._id, name: engineer.name, holderName: b.accountHolder || b.accountHolderName || b.holderName, bankName: b.bankName, account: b.accountNumber, ifsc: b.ifscCode || b.ifsc });
      }
      notice.notifyProfileChange({ role: 'engineer', id: engineer._id, name: engineer.name, changes: profileChangeList.filter((c) => c !== 'Bank details') });
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      engineer: {
        id: engineer._id,
        name: engineer.name,
        email: engineer.email,
        phone: engineer.phone,
        serviceCategories: engineer.serviceCategories,
        serviceCategory: engineer.serviceCategories?.[0] || '',
        skills: engineer.skills,
        secondarySkills: engineer.secondarySkills || [],
        address: engineer.address,
        rating: engineer.rating,
        totalJobs: engineer.totalJobs,
        completedJobs: engineer.completedJobs,
        status: engineer.status,
        profilePhoto: engineer.profilePhoto, // Include in response
        settings: engineer.settings,
        isPhoneVerified: engineer.isPhoneVerified,
        isEmailVerified: engineer.isEmailVerified,
        customFields: engineer.customFields || {},
        dob: engineer.dob,
        gender: engineer.gender,
        bankDetails: engineer.bankDetails,
        documents: engineer.documents,
        workLocations: engineer.workLocations,
        uploadedDocuments: engineer.uploadedDocuments,
        aadhar: engineer.aadhar,
        subServices: engineer.subServices,
        experience: engineer.experience,
        experienceLevel: engineer.experienceLevel,
        totalExperienceYears: engineer.totalExperienceYears,
        qualification: engineer.qualification,
        specialization: engineer.specialization,
        engineerDetails: engineer.engineerDetails
      }
    });
  } catch (error) {
    console.error('Update engineer profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile. Please try again.'
    });
  }
};

/**
 * Update engineer real-time location
 */
const updateLocation = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const { lat, lng } = req.body;

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ success: false, message: 'Latitude and Longitude are required' });
    }

    const latNum = Number(lat);
    const lngNum = Number(lng);

    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) {
      return res.status(400).json({ success: false, message: 'Latitude and Longitude must be numbers' });
    }
    if (latNum < -90 || latNum > 90 || lngNum < -180 || lngNum > 180) {
      return res.status(400).json({ success: false, message: 'Latitude must be -90..90 and Longitude -180..180' });
    }
    // [0,0] is the schema default and means "never set" — accepting it would
    // silently park the engineer in the Gulf of Guinea and make them
    // permanently unmatchable by $nearSphere.
    if (latNum === 0 && lngNum === 0) {
      return res.status(400).json({ success: false, message: 'Invalid coordinates (0,0)' });
    }

    // BOTH fields must be written:
    //   `location`    — { lat, lng } used by profile/display code
    //   `geoLocation` — GeoJSON Point, the 2dsphere-indexed field that
    //                   b2bEngineerEligibility.findEligibleEngineersInRadius
    //                   queries with $nearSphere for B2B dispatch.
    // Writing only `location` (the previous behaviour, copied from the Worker
    // controller where `location` IS the GeoJSON field) left geoLocation at its
    // [0,0] default, so no engineer could ever be matched to a job.
    await Engineer.findByIdAndUpdate(
      engineerId,
      {
        location: { lat: latNum, lng: lngNum, updatedAt: new Date() },
        geoLocation: { type: 'Point', coordinates: [lngNum, latNum] } // [lng, lat] order
      },
      { runValidators: true }
    );

    res.status(200).json({ success: true, message: 'Location updated' });
  } catch (error) {
    console.error('Location update error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Get profile completion percentage
 */
const getProfileCompletion = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const engineer = await Engineer.findById(engineerId);
    
    if (!engineer) return res.status(404).json({ success: false, message: 'Engineer not found' });

    let score = 0;
    
    // Personal Info (20%)
    if (engineer.name && engineer.phone && (engineer.email || engineer.address?.city)) score += 20;
    
    // Bank Details (15%)
    if (engineer.bankDetails?.accountNumber && engineer.bankDetails?.ifscCode) score += 15;
    
    // Documents (20%)
    if (engineer.documents?.aadhaar || engineer.aadhar?.document || (engineer.uploadedDocuments && engineer.uploadedDocuments.length > 0)) score += 20;
    
    // Work Locations (15%)
    if (engineer.workLocations?.primaryArea || engineer.serviceCategories?.length > 0 || (engineer.workLocations?.availableCities && engineer.workLocations.availableCities.length > 0)) score += 15;
    
    // Profile Photo (15%)
    if (engineer.profilePhoto) score += 15;

    // Custom Details (15%)
    // Calculate dynamically based on required FormConfig fields
    const FormConfig = require('../../models/FormConfig');
    try {
      const requiredDynamicFields = await FormConfig.find({ 
        role: 'engineer', 
        required: true 
      });

      let customFieldsScore = 0;
      if (requiredDynamicFields.length > 0) {
        let filledRequiredFields = 0;
        
        // Convert customFields to a plain object
        let customFieldsObj = {};
        if (engineer.customFields) {
          customFieldsObj = engineer.customFields instanceof Map 
            ? Object.fromEntries(engineer.customFields) 
            : engineer.customFields;
        }

        requiredDynamicFields.forEach(field => {
          const value = customFieldsObj[field.fieldKey];
          if (value !== undefined && value !== null && value !== '' && (!Array.isArray(value) || value.length > 0)) {
            filledRequiredFields++;
          }
        });

        // Add proportional score (max 15%)
        customFieldsScore = Math.floor((filledRequiredFields / requiredDynamicFields.length) * 15);
      } else {
        // Fallback
        const hasCustomFields = engineer.customFields && (
          (engineer.customFields instanceof Map && engineer.customFields.size > 0) || 
          (typeof engineer.customFields === 'object' && Object.keys(engineer.customFields).length > 0)
        );
        if (hasCustomFields) customFieldsScore = 15;
      }
      score += customFieldsScore;
    } catch (err) {
      console.error('Error calculating dynamic customFields score:', err);
      // Fallback
      const hasCustomFields = engineer.customFields && (
        (engineer.customFields instanceof Map && engineer.customFields.size > 0) || 
        (typeof engineer.customFields === 'object' && Object.keys(engineer.customFields).length > 0)
      );
      if (hasCustomFields) score += 15;
    }

    res.status(200).json({ success: true, data: { completionPercentage: score } });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to calculate profile completion' });
  }
};

/**
 * Update Bank Details
 */
const updateBankDetails = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const engineer = await Engineer.findByIdAndUpdate(engineerId, { bankDetails: req.body }, { new: true });
    if (engineer) {
      const b = req.body || {};
      require('../../services/notification/profileChangeNotice').notifyBankChange({ role: 'engineer', id: engineer._id, name: engineer.name, holderName: b.accountHolder || b.accountHolderName || b.holderName, bankName: b.bankName, account: b.accountNumber, ifsc: b.ifscCode || b.ifsc });
    }
    res.status(200).json({ success: true, message: 'Bank details updated', engineer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Update Work Locations
 */
const updateWorkLocations = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const engineer = await Engineer.findById(engineerId);
    if (!engineer) return res.status(404).json({ success: false, message: 'Engineer not found' });

    const b = req.body || {};
    const currentWL = engineer.workLocations?.toObject ? engineer.workLocations.toObject() : (engineer.workLocations || {});
    const nextWL = { ...currentWL, ...b };
    if (b.useDefaultRadius === true) {
      const { getPlatformDefaultRadiusKm } = require('../../services/partnerPhoneOtp.service');
      nextWL.useDefaultRadius = true;
      nextWL.serviceRadius = await getPlatformDefaultRadiusKm();
    } else if (b.useDefaultRadius === false || b.serviceRadius !== undefined) {
      nextWL.useDefaultRadius = false;
      nextWL.serviceRadius = Math.min(200, Math.max(1, Number(b.serviceRadius) || currentWL.serviceRadius || 10));
    }
    engineer.workLocations = nextWL;
    await engineer.save();
    res.status(200).json({ success: true, message: 'Work locations updated', engineer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Update Documents
 */
const updateDocuments = async (req, res) => {
  try {
    const engineerId = req.user.id;
    const engineer = await Engineer.findById(engineerId);
    
    engineer.documents = { ...engineer.documents, ...req.body, status: 'Pending' };
    await engineer.save();
    require('../../services/notification/profileChangeNotice').notifyProfileChange({ role: 'engineer', id: engineer._id, name: engineer.name, changes: ['Documents (sent for re-verification)'] });
    
    res.status(200).json({ success: true, message: 'Documents updated', engineer });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Update engineer skills profile (structured sub-services)
 */
const updateSkillsProfile = async (req, res) => {
  try {
    const engineerId = req.user.id || req.user._id;
    const { subServices, serviceCategories, secondarySkills } = req.body;

    const engineer = await Engineer.findById(engineerId);
    if (!engineer) {
      return res.status(404).json({
        success: false,
        message: 'Engineer not found'
      });
    }

    // Process subServices safely
    let updatedSubServices = [];
    if (Array.isArray(subServices)) {
      const existingList = Array.isArray(engineer.subServices) ? engineer.subServices : [];

      updatedSubServices = subServices
        .filter(item => item && item.subServiceId && mongoose.Types.ObjectId.isValid(item.subServiceId))
        .map(item => {
          const itemIdStr = item.subServiceId.toString();
          
          // Find matching existing subservice to preserve customSkills status
          const existingSubService = existingList.find(
            s => s && s.subServiceId && s.subServiceId.toString() === itemIdStr
          );
          
          const existingCustomSkills = (existingSubService && Array.isArray(existingSubService.customSkills)) 
            ? existingSubService.customSkills 
            : [];
          
          // Process customSkills safely
          const customSkillsPayload = Array.isArray(item.customSkills) ? item.customSkills : [];
          const processedCustomSkills = customSkillsPayload.map(cs => {
            const skillName = typeof cs === 'string' ? cs.trim() : (cs?.name ? cs.name.trim() : '');
            if (!skillName) return null;

            const existing = existingCustomSkills.find(
              ecs => ecs?.name && ecs.name.toLowerCase() === skillName.toLowerCase()
            );

            if (existing) {
              return {
                _id: existing._id,
                name: existing.name,
                status: existing.status || 'pending'
              };
            } else {
              return {
                name: skillName,
                status: 'pending'
              };
            }
          }).filter(Boolean);

          return {
            subServiceId: new mongoose.Types.ObjectId(itemIdStr),
            name: item.name || '',
            skills: Array.isArray(item.skills) ? item.skills : [],
            customSkills: processedCustomSkills,
            tools: Array.isArray(item.tools) ? item.tools : [],
            experienceLevel: item.experienceLevel || '',
            yearsOfExperience: Number(item.yearsOfExperience) || 0
          };
        });
    }

    const updateFields = {
      subServices: updatedSubServices
    };

    if (Array.isArray(serviceCategories) && serviceCategories.length > 0) {
      updateFields.serviceCategories = serviceCategories;
    }
    
    if (Array.isArray(secondarySkills)) {
      updateFields.secondarySkills = secondarySkills;
    }

    const updatedEngineer = await Engineer.findByIdAndUpdate(
      engineerId,
      { $set: updateFields },
      { new: true, runValidators: false }
    );

    res.status(200).json({
      success: true,
      message: 'Skills profile updated successfully',
      engineer: updatedEngineer,
      subServices: updatedEngineer.subServices,
      serviceCategories: updatedEngineer.serviceCategories,
      secondarySkills: updatedEngineer.secondarySkills
    });
  } catch (error) {
    console.error('Update engineer skills profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update skills profile',
      error: error.message
    });
  }
};

/**
 * Upload Engineer Profile Photo
 */
const uploadProfilePhoto = async (req, res) => {
  try {
    const engineerId = req.user.id || req.user._id;

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No image file provided'
      });
    }

    // req.file.path contains the Cloudinary URL because we use multer-storage-cloudinary
    const imageUrl = req.file.path;

    const engineer = await Engineer.findByIdAndUpdate(
      engineerId,
      { profilePhoto: imageUrl },
      { new: true }
    ).select('-password -__v');

    if (!engineer) {
      return res.status(404).json({
        success: false,
        message: 'Engineer not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Profile photo updated successfully',
      imageUrl,
      user: engineer
    });
  } catch (error) {
    console.error('Engineer profile photo upload error:', error);
    res.status(500).json({
      success: false,
      message: 'Unable to upload photo. Please try again.',
      error: error.message
    });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  updateLocation,
  getProfileCompletion,
  updateBankDetails,
  updateWorkLocations,
  updateDocuments,
  updateSkillsProfile,
  uploadProfilePhoto
};


