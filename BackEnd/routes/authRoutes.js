const express = require('express');
const router = express.Router();
const User = require('../models/User');
const bcrypt = require('bcryptjs');

// 1. LOGIN ENDPOINT
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};

    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
    }

    const cleanUsername = username.toLowerCase().trim();

    // Query user directly
    const user = await User.findOne({ username: cleanUsername });

    if (!user) {
      return res.status(400).json({ message: 'Invalid username or password' });
    }

    // Compare plain text password with hashed password in DB
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid username or password' });
    }

    // Return User Data & Permissions
    res.json({
      token: 'mock-jwt-token-green-erp-xyz',
      role: user.role,
      username: user.username,
      permissions: user.permissions
    });
  } catch (err) {
    console.error('❌ Login Error:', err);
    res.status(500).json({ message: 'Server error during login: ' + err.message });
  }
});

// 2. GET ALL USERS
router.get('/users', async (req, res) => {
  try {
    const users = await User.find({}, '-password');
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 3. REGISTER NEW USER
router.post('/register', async (req, res) => {
  const { username, password, role } = req.body || {};
  try {
    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required.' });
    }

    const cleanUsername = username.toLowerCase().trim();
    const userExists = await User.findOne({ username: cleanUsername });
    
    if (userExists) {
      return res.status(400).json({ message: 'Username already taken.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new User({
      username: cleanUsername,
      password: hashedPassword,
      role: role || 'User',
      permissions: { dashboard: true }
    });

    await newUser.save();
    res.status(201).json({ message: 'User registered successfully!' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 4. UPDATE USER PERMISSIONS
router.put('/users/:id/permissions', async (req, res) => {
  const { permissions } = req.body;
  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      { permissions },
      { new: true }
    ).select('-password');
    
    res.json({ message: 'Access controls updated successfully!', updatedUser });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
