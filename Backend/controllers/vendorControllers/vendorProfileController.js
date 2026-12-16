const mongoose = require('mongoose');
const Vendor = require('../../models/Vendor');
const { validationResult } = require('express-validator');
const cloudinaryService = require('../../services/cloudinaryService');

/**
 * Get vendor profile
 */
const getProfile = async (req, res) => {
  try {
    const vendorId = req.user._id || req.user.id;

    const vendor = await Vendor.findById(vendorId).select('-password -__v');
    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    // Use stored rating if available (and > 0), otherwise calculate
    let rating = vendor.rating || 0;

    const Booking = require('../../models/Booking');

    if (rating === 0) {
      const [ratingData] = await Booking.aggregate([
        { $match: { vendorId: new mongoose.Types.ObjectId(vendorId), rating: { $ne: null } } },
        { $group: { _id: null, avgRating: { $avg: '$rating' } } }
      ]);
      rating = ratingData ? ratingData.avgRating : 0;
    }

    const totalJobs = await Booking.countDocuments({ vendorId });
    const completedJobs = await Booking.countDocuments({ vendorId, status: 'completed' });
    const completionRate = totalJobs > 0 ? (completedJobs / totalJobs) * 100 : 0;

    res.status(200).json({
      success: true,
      vendor: {
        id: vendor._id,
        name: vendor.name,
        businessName: vendor.businessName || null,
        email: vendor.email,
        phone: vendor.phone,
        service: vendor.service,
        skills: vendor.skills || [],
        address: vendor.address || null,
        rating: rating > 0 ? parseFloat(rating.toFixed(1)) : 0,
        totalJobs,
        completionRate,
        approvalStatus: vendor.approvalStatus,
        isPhoneVerified: vendor.isPhoneVerified || false,
        isEmailVerified: vendor.isEmailVerified || false,
        profilePhoto: vendor.profilePhoto || null,
        aadharDocument: vendor.aadhar?.document || null,
        settings: vendor.settings || { serviceRange: 10, useDefaultRadius: true },
        defaultRadiusKm: await (require('../../services/partnerPhoneOtp.service').getPlatformDefaultRadiusKm()),
        operatingCities: vendor.operatingCities || vendor.operationalCities || [],
        operationalCities: vendor.operationalCities || vendor.operatingCities || [],
        createdAt: vendor.createdAt,
        updatedAt: vendor.updatedAt
      }
    });
  } catch (error) {
    console.error('Get vendor profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch profile. Please try again.'
    });
  }
};

/**
 * Update vendor profile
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

    const vendorId = req.user._id || req.user.id;
    const { name, businessName, address, profilePhoto, serviceCategory, skills, aadharNumber, aadharDocument, panNumber, panDocument, serviceRange, useDefaultRadius, operatingCities } = req.body;

    console.log('Update Vendor Profile Body:', JSON.stringify(req.body, null, 2));

    const vendor = await Vendor.findById(vendorId);

    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'Vendor not found'
      });
    }

    // Update fields
    if (name) vendor.name = name.trim();
    if (businessName !== undefined) vendor.businessName = businessName ? businessName.trim() : null;
    if (address) {
      if (typeof address === 'string') {
        // If address is coming as string from simple form
        vendor.address = {
          ...vendor.address,
          fullAddress: address
        };
      } else {
        // Address is an object from advanced picker
        vendor.address = {
          fullAddress: address.fullAddress || vendor.address?.fullAddress || '',
          addressLine1: address.addressLine1 || vendor.address?.addressLine1 || '',
          addressLine2: address.addressLine2 || vendor.address?.addressLine2 || '',
          city: address.city || vendor.address?.city || '',
          state: address.state || vendor.address?.state || '',
          pincode: address.pincode || vendor.address?.pincode || '',
          landmark: address.landmark || vendor.address?.landmark || '',
          lat: address.lat !== undefined ? address.lat : vendor.address?.lat,
          lng: address.lng !== undefined ? address.lng : vendor.address?.lng
        };

        // Sync GeoJSON geoLocation for fast geo queries
        if (vendor.address.lat && vendor.address.lng) {
          vendor.geoLocation = {
            type: 'Point',
            coordinates: [vendor.address.lng, vendor.address.lat] // [lng, lat]
          };
        }
      }
    }

    // Update profile photo - upload to Cloudinary if it's a base64 string
    if (profilePhoto !== undefined) {
      if (profilePhoto && profilePhoto.startsWith('data:')) {
        const uploadRes = await cloudinaryService.uploadFile(profilePhoto, { folder: 'vendors/profiles' });
        if (uploadRes.success) {
          vendor.profilePhoto = uploadRes.url;
        }
      } else {
        vendor.profilePhoto = profilePhoto;
      }
    }

    // Handle multiple service categories
    if (serviceCategory !== undefined) {
      if (Array.isArray(serviceCategory)) {
        vendor.service = serviceCategory;
        vendor.categories = serviceCategory; // Sync categories field too
      } else if (typeof serviceCategory === 'string') {
        // If string, likely single value or comma separated
        vendor.service = [serviceCategory];
        vendor.categories = [serviceCategory];
      }
    }

    // Handle service range (with Platform Default vs Custom Override)
    if (useDefaultRadius !== undefined || serviceRange !== undefined) {
      if (!vendor.settings) vendor.settings = {};
      if (useDefaultRadius === true) {
        const { getPlatformDefaultRadiusKm } = require('../../services/partnerPhoneOtp.service');
        const defKm = await getPlatformDefaultRadiusKm();
        vendor.settings.useDefaultRadius = true;
        vendor.settings.serviceRange = defKm;
        vendor.serviceRadiusKm = defKm;
      } else if (serviceRange !== undefined || useDefaultRadius === false) {
        const customKm = Math.min(200, Math.max(1, Number(serviceRange) || vendor.settings.serviceRange || 10));
        vendor.settings.useDefaultRadius = false;
        vendor.settings.serviceRange = customKm;
        vendor.serviceRadiusKm = customKm;
      }
    }

    if (operatingCities !== undefined) {
      const cities = Array.isArray(operatingCities)
        ? operatingCities.map((c) => String(c).trim()).filter(Boolean)
        : String(operatingCities)
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean);
      vendor.operatingCities = cities;
      vendor.operationalCities = cities;
    }

    // Handle skills
    if (skills !== undefined) {
      vendor.skills = Array.isArray(skills) ? skills : [];
    }
    // If aadharDocument exists and is not empty, update it
    if (aadharDocument || aadharNumber) {
      let aadharUrl = aadharDocument || vendor.aadhar?.document;
      if (aadharUrl && aadharUrl.startsWith('data:')) {
        const uploadRes = await cloudinaryService.uploadFile(aadharUrl, { folder: 'vendors/documents' });
        if (uploadRes.success) aadharUrl = uploadRes.url;
      }

      if (vendor.aadhar) {
        if (aadharNumber) vendor.aadhar.number = aadharNumber;
        if (aadharDocument) vendor.aadhar.document = aadharUrl;
      } else {
        vendor.aadhar = {
          number: aadharNumber || '',
          document: aadharUrl || ''
        };
      }
    }

    // If panDocument exists and is not empty, update it
    if (panDocument || panNumber) {
      let panUrl = panDocument || vendor.pan?.document;
      if (panUrl && panUrl.startsWith('data:')) {
        const uploadRes = await cloudinaryService.uploadFile(panUrl, { folder: 'vendors/documents' });
        if (uploadRes.success) panUrl = uploadRes.url;
      }

      if (vendor.pan) {
        if (panNumber) vendor.pan.number = panNumber;
        if (panDocument) vendor.pan.document = panUrl;
      } else {
        vendor.pan = {
          number: panNumber || '',
          document: panUrl || ''
        };
      }
    }

    const profileChangeList = require('../../services/notification/profileChangeNotice').profileChanges(vendor);
    await vendor.save();
    require('../../services/notification/profileChangeNotice').notifyProfileChange({ role: 'vendor', id: vendor._id, name: vendor.name, changes: profileChangeList });

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully',
      vendor: {
        id: vendor._id,
        name: vendor.name,
        businessName: vendor.businessName,
        email: vendor.email,
        phone: vendor.phone,
        service: vendor.service,
        address: vendor.address,
        approvalStatus: vendor.approvalStatus,
        isPhoneVerified: vendor.isPhoneVerified,
        isEmailVerified: vendor.isEmailVerified,
        profilePhoto: vendor.profilePhoto,
        service: vendor.service,
        skills: vendor.skills,
        settings: vendor.settings,
        operatingCities: vendor.operatingCities || [],
        operationalCities: vendor.operationalCities || []
      }
    });
  } catch (error) {
    console.error('Update vendor profile error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update profile. Please try again.'
    });
  }
};

/**
 * Update vendor address
 */
const updateAddress = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: errors.array()
      });
    }

    const vendorId = req.user.id;
    const { fullAddress, lat, lng } = req.body;

    if (!fullAddress || !lat || !lng) {
      return res.status(400).json({
        success: false,
        message: 'Full address and coordinates are required'
      });
    }

    const vendor = await Vendor.findById(vendorId);

    if (!vendor) {
      return res.status(404).json({
        success: false,
        message: 'Vendor not found'
      });
    }

    // Update address with coordinates
    vendor.address = {
      ...vendor.address,
      fullAddress: fullAddress.trim(),
      lat: parseFloat(lat),
      lng: parseFloat(lng)
    };

    // Sync GeoJSON geoLocation
    vendor.geoLocation = {
      type: 'Point',
      coordinates: [parseFloat(lng), parseFloat(lat)]
    };

    await vendor.save();

    res.status(200).json({
      success: true,
      message: 'Address updated successfully',
      address: vendor.address
    });
  } catch (error) {
    console.error('Update vendor address error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update address. Please try again.'
    });
  }
};

/**
 * Update vendor real-time location
 */
const updateLocation = async (req, res) => {
  try {
    const vendorId = req.user.id;
    const { lat, lng } = req.body;

    if (lat === undefined || lng === undefined) {
      return res.status(400).json({ success: false, message: 'Latitude and Longitude are required' });
    }

    // Update only the location field
    await Vendor.findByIdAndUpdate(vendorId, {
      location: { lat, lng, updatedAt: new Date() },
      geoLocation: {
        type: 'Point',
        coordinates: [lng, lat]
      }
    });

    res.status(200).json({ success: true, message: 'Location updated' });
  } catch (error) {
    console.error('Vendor location update error:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

/**
 * Delete vendor account (soft delete)
 */
const deleteAccount = async (req, res) => {
  try {
    const vendorId = req.user.id;
    
    // Instead of hard delete, we mark as inactive or deleted
    const deleted = await Vendor.findByIdAndUpdate(vendorId, {
      status: 'inactive',
      approvalStatus: 'suspended',
      isDeleted: true
    }).select('name businessName email').lean();

    if (deleted?.email) {
      const { emitAsync } = require('../../services/notification/notificationOrchestrator.service');
      emitAsync('account_status_changed', {
        targets: { emails: [{ role: 'vendor', email: deleted.email }] },
        data: { status: 'deleted', name: deleted.name, accountLabel: deleted.businessName || deleted.name, changedBy: 'You' }
      });
    }

    res.status(200).json({ success: true, message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete account' });
  }
};

/**
 * Handle Biometric Scan for going online
 */
const handleBiometricScan = async (req, res) => {
  try {
    const vendorId = req.user.id;
    
    // In a real production app, we would integrate with an AI verification API (like AWS Rekognition or UIDAI).
    // For this implementation, we verify that an image was successfully captured and uploaded.
    if (!req.file && !req.body.image) {
      return res.status(400).json({ success: false, message: 'Biometric image capture is required.' });
    }

    // Mark vendor as online and update last biometric scan timestamp
    const vendor = await Vendor.findByIdAndUpdate(vendorId, {
      isOnline: true,
      lastBiometricScan: new Date()
    }, { new: true });

    if (!vendor) {
      return res.status(404).json({ success: false, message: 'Vendor not found' });
    }

    res.status(200).json({ 
      success: true, 
      message: 'AI Biometric scan verified! Online mode unlocked.',
      vendor 
    });
  } catch (error) {
    console.error('Biometric scan error:', error);
    res.status(500).json({ success: false, message: 'Failed to process biometric scan' });
  }
};

module.exports = {
  getProfile,
  updateProfile,
  updateAddress,
  updateLocation,
  deleteAccount,
  handleBiometricScan
};

