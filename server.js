// Mini Social Network Platform — Express.js + MongoDB (single file)
// Run: npm install express mongoose bcryptjs jsonwebtoken cors
// Start: node server.js

const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const app = express();
const secret = 'supersecretkey';

// --- Connect to MongoDB ---
mongoose.connect('mongodb://localhost:27017/minisocial', { useNewUrlParser: true, useUnifiedTopology: true });

// --- Models ---
const userSchema = new mongoose.Schema({
    username: { type: String, unique: true },
    password: String,
    bio: String,
    followers: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    following: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Post' }]
});
const postSchema = new mongoose.Schema({
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    content: String,
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    comments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Comment' }],
    createdAt: { type: Date, default: Date.now }
});
const commentSchema = new mongoose.Schema({
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    post: { type: mongoose.Schema.Types.ObjectId, ref: 'Post' },
    content: String,
    createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);
const Post = mongoose.model('Post', postSchema);
const Comment = mongoose.model('Comment', commentSchema);

// --- Middleware ---
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Serve frontend

// --- Auth Middleware ---
function auth(req, res, next) {
    const token = req.headers.authorization?.split(' ')[1];
    if (!token) return res.sendStatus(401);
    jwt.verify(token, secret, (err, decoded) => {
        if (err) return res.sendStatus(403);
        req.userId = decoded.id;
        next();
    });
}

// --- Routes ---

// Register
app.post('/api/register', async (req, res) => {
    const { username, password, bio } = req.body;
    const hashed = await bcrypt.hash(password, 10);
    try {
        const user = await User.create({ username, password: hashed, bio });
        res.json({ user });
    } catch (e) {
        res.status(400).json({ error: 'User already exists.' });
    }
});

// Login
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({ error: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user._id }, secret);
    res.json({ token, user });
});

// Profile
app.get('/api/profile/:username', async (req, res) => {
    const user = await User.findOne({ username: req.params.username }).populate('followers following');
    if (!user) return res.sendStatus(404);
    res.json(user);
});

// Follow/unfollow
app.post('/api/follow/:username', auth, async (req, res) => {
    const target = await User.findOne({ username: req.params.username });
    const user = await User.findById(req.userId);
    if (!target || !user) return res.sendStatus(404);
    if (target.followers.includes(user._id)) {
        // unfollow
        target.followers.pull(user._id);
        user.following.pull(target._id);
    } else {
        // follow
        target.followers.push(user._id);
        user.following.push(target._id);
    }
    await target.save();
    await user.save();
    res.json({ following: user.following });
});

// Create post
app.post('/api/posts', auth, async (req, res) => {
    const post = await Post.create({ author: req.userId, content: req.body.content, likes: [], comments: [] });
    res.json(post);
});

// Get timeline (posts)
app.get('/api/posts', async (req, res) => {
    const posts = await Post.find().populate('author likes comments').sort('-createdAt').limit(20);
    res.json(posts);
});

// Like post
app.post('/api/posts/:id/like', auth, async (req, res) => {
    const post = await Post.findById(req.params.id);
    const user = await User.findById(req.userId);
    if (!post || !user) return res.sendStatus(404);
    if (post.likes.includes(user._id)) {
        post.likes.pull(user._id);
        user.likes.pull(post._id);
    } else {
        post.likes.push(user._id);
        user.likes.push(post._id);
    }
    await post.save();
    await user.save();
    res.json(post);
});

// Comment on post
app.post('/api/posts/:id/comment', auth, async (req, res) => {
    const comment = await Comment.create({
        author: req.userId,
        post: req.params.id,
        content: req.body.content
    });
    const post = await Post.findById(req.params.id);
    post.comments.push(comment._id);
    await post.save();
    res.json(comment);
});

// Get comments
app.get('/api/posts/:id/comments', async (req, res) => {
    const comments = await Comment.find({ post: req.params.id }).populate('author').sort('-createdAt');
    res.json(comments);
});

// --- Simple Frontend (public/index.html) ---
app.get('/', (req, res) => {
    res.sendFile(__dirname + '/public/index.html');
});

// --- Start server ---
app.listen(3000, () => console.log('Server running on http://localhost:3000'));
