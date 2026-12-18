// 1. Initialise Express
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
const PORT = 5000;

// 2. JSON Middleware
app.use(express.json());

// 3. Enable CORS
app.use(cors({
    origin: ["http://localhost:3000"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"]
}));


// ================= SCHEMAS =================

// 4. Admin User Schema
const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    password: { type: String, required: true },
    role: { type: String, default: "admin" }
});
const User = mongoose.model("User", userSchema);

// 5. Resource Schema
const isValidUrl = (value) => {
    if (!value) return true;
    try {
        const u = new URL(value);
        return u.protocol === "http:" || u.protocol === "https:";
    } catch (e) {
        return false;
    }
};

const resourceSchema = new mongoose.Schema({
    title: { type: String, required: [true, "Title is required"], trim: true },
    category: {
        type: String,
        required: [true, "Category is required"],
        enum: ["Rights", "Scheme", "Helpline", "Organization"]
    },
    description: {
        type: String,
        required: [true, "Description is required"],
        minlength: [20, "Description must be at least 20 characters"]
    },
    contactNumber: { type: String, trim: true },
    websiteLink: {
        type: String,
        trim: true,
        validate: { validator: isValidUrl, message: "Website link must be a valid URL" }
    },
    dateAdded: { type: Date, default: Date.now }
});
const Resource = mongoose.model("Resource", resourceSchema);

// Error helper
const handleError = (err, res) => {
    if (err.name === "ValidationError") {
        const messages = Object.values(err.errors).map((e) => e.message);
        return res.status(400).json({ message: messages.join(", ") });
    }
    if (err.name === "CastError") {
        return res.status(404).json({ message: "Resource not found" });
    }
    res.status(500).json({ message: "Server error" });
};


// ================= ADMIN =================

// 6. Admin Login
app.post("/api/auth/login", async(req, res) => {
    try {
        const { email, password } = req.body || {};

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password required" });
        }

        const user = await User.findOne({ email: email.toLowerCase() });

        if (!user || user.password !== password) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        res.json({ message: "Login successful", user: { name: user.name, email: user.email, role: user.role } });
    } catch (err) {
        res.status(500).json({ message: "Server error" });
    }
});


// ================= RESOURCE MANAGEMENT =================

// 7. Health Check
app.get("/", (req, res) => {
    res.send("Women Support Awareness Portal is running successfully with MongoDB.");
});

// 8. Fetch All Resources (optional ?category= and ?search=)
app.get("/api/resources", async(req, res) => {
    try {
        const filter = {};
        if (req.query.category) filter.category = req.query.category;
        if (req.query.search) {
            const safe = req.query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            filter.title = { $regex: safe, $options: "i" };
        }
        res.json(await Resource.find(filter).sort({ dateAdded: -1 }));
    } catch (err) {
        handleError(err, res);
    }
});

// 9. Fetch Resource by ID
app.get("/api/resources/:id", async(req, res) => {
    try {
        const resource = await Resource.findById(req.params.id);
        if (!resource) return res.status(404).json({ message: "Resource not found" });
        res.json(resource);
    } catch (err) {
        handleError(err, res);
    }
});

// 10. Add Resource
app.post("/api/resources", async(req, res) => {
    try {
        res.status(201).json(await Resource.create(req.body));
    } catch (err) {
        handleError(err, res);
    }
});

// 11. Update Resource (PUT and PATCH rendum work aagum)
const updateResource = async(req, res) => {
    try {
        const updated = await Resource.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
            runValidators: true
        });
        if (!updated) return res.status(404).json({ message: "Resource not found" });
        res.json(updated);
    } catch (err) {
        handleError(err, res);
    }
};
app.put("/api/resources/:id", updateResource);
app.patch("/api/resources/:id", updateResource);

// 12. Delete Resource
app.delete("/api/resources/:id", async(req, res) => {
    try {
        const result = await Resource.findByIdAndDelete(req.params.id);
        if (!result) return res.status(404).json({ message: "Resource not found" });
        res.json({ message: "Resource deleted successfully" });
    } catch (err) {
        handleError(err, res);
    }
});


// ================= SAMPLE DATA (first time mattum) =================

const sampleResources = [
    { title: "Protection of Women from Domestic Violence Act, 2005", category: "Rights", description: "Law that protects women from physical, emotional, sexual and economic abuse at home and allows them to seek protection orders and residence.", websiteLink: "https://wcd.gov.in" },
    { title: "Sexual Harassment of Women at Workplace (POSH) Act, 2013", category: "Rights", description: "Requires workplaces to set up an Internal Committee to handle complaints of sexual harassment and protects women at work.", websiteLink: "https://wcd.gov.in" },
    { title: "Beti Bachao Beti Padhao", category: "Scheme", description: "Government campaign that promotes the survival, protection and education of the girl child across India.", websiteLink: "https://wcd.gov.in" },
    { title: "Pradhan Mantri Matru Vandana Yojana", category: "Scheme", description: "Maternity benefit scheme that gives financial support to pregnant and lactating women for the first living child.", websiteLink: "https://wcd.gov.in" },
    { title: "Women Helpline 181", category: "Helpline", description: "24x7 helpline that gives emergency and non-emergency support and information to women affected by violence.", contactNumber: "181" },
    { title: "Emergency Response Support System (112)", category: "Helpline", description: "Single emergency number for police, fire and ambulance help anywhere in India, available all day.", contactNumber: "112" },
    { title: "National Commission for Women", category: "Organization", description: "Statutory body that reviews laws for women, takes up complaints and advises the government on issues affecting women.", websiteLink: "https://ncw.nic.in" },
    { title: "One Stop Centre (Sakhi)", category: "Organization", description: "Centres that give women affected by violence medical aid, police help, legal counselling and temporary shelter under one roof.", contactNumber: "181", websiteLink: "https://wcd.gov.in" }
];

async function seedIfEmpty() {
    if ((await User.countDocuments()) === 0) {
        await User.create({ name: "Admin", email: "admin@portal.com", password: "admin123" });
        console.log("Admin created: admin@portal.com / admin123");
    }
    if ((await Resource.countDocuments()) === 0) {
        await Resource.insertMany(sampleResources);
        console.log("8 sample resources added");
    }
}


// ================= START =================

// 13. Connect to MongoDB
mongoose.connect("mongodb://127.0.0.1:27017/womenportal")
    .then(async() => {
        console.log("MongoDB connected successfully!");
        await seedIfEmpty();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch(err => console.log(err));