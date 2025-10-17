const express = require("express");
const QRCode = require("qrcode");
const { Jimp } = require("jimp");
const axios = require("axios");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use("/storage", express.static("storage")); // Serve static files from storage

// Validation middleware untuk query params
const validateQRParams = (req, res, next) => {
  const { data } = req.query;

  if (!data) {
    return res.status(400).json({
      status: "error",
      message: 'Parameter "data" is required',
    });
  }

  next();
};

// Default logo URL (dummy logo)
const DEFAULT_LOGO_URL =
  "https://via.placeholder.com/100x100/000000/FFFFFF?text=LOGO";

// Helper function untuk download logo
async function downloadLogo(logoUrl) {
  try {
    const response = await axios.get(logoUrl, { responseType: "arraybuffer" });
    return Buffer.from(response.data);
  } catch (error) {
    console.log("Failed to download logo, using default");
    // Return null to use default logo
    return null;
  }
}

// Helper function untuk create default logo
async function createDefaultLogo() {
  try {
    // Create a slightly rectangular logo to test flexible aspect ratio
    const logo = new Jimp({ width: 120, height: 80, color: "#2563eb" });
    const font = await Jimp.loadFont(Jimp.FONT_SANS_32_WHITE);

    // Add rounded corners effect
    logo.scan(
      0,
      0,
      logo.bitmap.width,
      logo.bitmap.height,
      function (x, y, idx) {
        const radius = 10;
        const distanceFromCorner = Math.min(
          Math.min(x, logo.bitmap.width - x),
          Math.min(y, logo.bitmap.height - y)
        );

        if (distanceFromCorner < radius) {
          const cornerDistance = Math.sqrt(
            Math.pow(Math.min(x, logo.bitmap.width - x) - radius, 2) +
              Math.pow(Math.min(y, logo.bitmap.height - y) - radius, 2)
          );

          if (cornerDistance > radius) {
            this.bitmap.data[idx + 3] = 0; // Make transparent
          }
        }
      }
    );

    // Add text
    logo.print(font, 30, 24, "LOGO");

    return await logo.getBuffer("image/png");
  } catch (error) {
    console.error("Error creating default logo:", error);
    return null;
  }
}

// Helper function untuk generate QR dengan logo
async function generateQRWithLogo(data, logoBuffer, width = 300, height = 300) {
  try {
    // Generate QR code
    const qrBuffer = await QRCode.toBuffer(data, {
      width: width,
      height: height,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    });

    // Load QR code image
    const qrImage = await Jimp.read(qrBuffer);

    if (logoBuffer) {
      // Load logo
      const logo = await Jimp.read(logoBuffer);

      // Calculate maximum logo dimensions (60% of QR code size)
      const maxLogoSize = Math.min(width, height) * 0.3;

      // Get original logo dimensions
      const originalWidth = logo.bitmap.width;
      const originalHeight = logo.bitmap.height;

      // Calculate aspect ratio
      const aspectRatio = originalWidth / originalHeight;

      let newWidth, newHeight;

      // Resize while maintaining aspect ratio
      if (aspectRatio > 1) {
        // Landscape: width > height
        newWidth = maxLogoSize;
        newHeight = maxLogoSize / aspectRatio;
      } else if (aspectRatio < 1) {
        // Portrait: height > width
        newHeight = maxLogoSize;
        newWidth = maxLogoSize * aspectRatio;
      } else {
        // Square: width = height
        newWidth = maxLogoSize;
        newHeight = maxLogoSize;
      }

      // Ensure minimum size constraints
      const minSize = 20; // minimum 20px
      newWidth = Math.max(newWidth, minSize);
      newHeight = Math.max(newHeight, minSize);

      // Ensure maximum size constraints (don't exceed 50% of QR code)
      const maxSize = Math.min(width, height) * 0.3;
      if (newWidth > maxSize) {
        newHeight = (newHeight * maxSize) / newWidth;
        newWidth = maxSize;
      }
      if (newHeight > maxSize) {
        newWidth = (newWidth * maxSize) / newHeight;
        newHeight = maxSize;
      }

      // Resize logo with calculated dimensions
      logo.resize({ w: Math.round(newWidth), h: Math.round(newHeight) });

      // Calculate center position
      const x = Math.round((qrImage.bitmap.width - logo.bitmap.width) / 2);
      const y = Math.round((qrImage.bitmap.height - logo.bitmap.height) / 2);

      // Composite logo onto QR code
      qrImage.composite(logo, x, y);
    }

    return await qrImage.getBuffer("image/png");
  } catch (error) {
    throw new Error(`Failed to generate QR code: ${error.message}`);
  }
}

// Helper function untuk extract activation code dari LPA string
function extractActivationCode(lpaString) {
  // Format: "LPA:1$SMDP$ACTIVATION_CODE"
  const parts = lpaString.split("$");
  if (parts.length >= 3) {
    return parts[2]; // ACTIVATION_CODE part
  }
  return null;
}

// Main endpoint untuk generate QR code
app.get("/generate-qr", validateQRParams, async (req, res) => {
  try {
    const { data, logo, width = 300, height = 300 } = req.query;

    // Parse dimensions
    const qrWidth = parseInt(width) || 300;
    const qrHeight = parseInt(height) || 300;

    let fileName;
    let filePath;
    let folderPath;

    // Check if data contains LPA
    if (data.includes("LPA")) {
      const activationCode = extractActivationCode(data);

      if (activationCode) {
        fileName = `${activationCode}.png`;
        folderPath = path.join(__dirname, "storage", "activation_code");
        filePath = path.join(folderPath, fileName);

        // Check if file already exists
        if (fs.existsSync(filePath)) {
          return res.json({
            status: "success",
            message: "QR code already exists",
            file_path: filePath,
            url: `${req.protocol}://${req.get(
              "host"
            )}/storage/activation_code/${fileName}`,
          });
        }
      } else {
        // If can't extract activation code, treat as general
        fileName = `qr_${Date.now()}.png`;
        folderPath = path.join(__dirname, "storage", "general");
        filePath = path.join(folderPath, fileName);
      }
    } else {
      // General QR code
      fileName = `qr_${Date.now()}.png`;
      folderPath = path.join(__dirname, "storage", "general");
      filePath = path.join(folderPath, fileName);
    }

    // Ensure folder exists
    if (!fs.existsSync(folderPath)) {
      fs.mkdirSync(folderPath, { recursive: true });
    }

    // Download or create logo
    let logoBuffer = null;
    if (logo) {
      logoBuffer = await downloadLogo(logo);
    }

    // If no logo provided or download failed, create default
    if (!logoBuffer) {
      logoBuffer = await createDefaultLogo();
    }

    // Generate QR code with logo
    const qrBuffer = await generateQRWithLogo(
      data,
      logoBuffer,
      qrWidth,
      qrHeight
    );

    // Save file
    fs.writeFileSync(filePath, qrBuffer);

    // Determine URL path based on folder
    const urlPath =
      data.includes("LPA") && extractActivationCode(data)
        ? `activation_code/${fileName}`
        : `general/${fileName}`;

    res.json({
      status: "success",
      message: "QR code generated successfully",
      file_path: filePath,
      url: `${req.protocol}://${req.get("host")}/storage/${urlPath}`,
    });
  } catch (error) {
    console.error("Error generating QR code:", error);
    res.status(500).json({
      status: "error",
      message: error.message || "Internal server error",
    });
  }
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "success",
    message: "QR Code Generator API is running",
    timestamp: new Date().toISOString(),
  });
});

// API documentation endpoint
app.get("/", (req, res) => {
  res.json({
    name: "QR Code Generator API",
    version: "1.0.0",
    endpoints: {
      "GET /generate-qr": {
        description: "Generate QR code with optional logo",
        parameters: {
          data: "Required. QR code content",
          logo: "Optional. Logo URL",
          width: "Optional. QR code width (default: 300)",
          height: "Optional. QR code height (default: 300)",
        },
        example:
          "/generate-qr?data=LPA:1$SMDP$ABC123&logo=https://example.com/logo.png&width=400&height=400",
      },
      "GET /health": {
        description: "Health check endpoint",
      },
    },
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    status: "error",
    message: "Something went wrong!",
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: "Endpoint not found",
  });
});

app.listen(PORT, () => {
  console.log(`QR Code Generator API is running on port ${PORT}`);
  console.log(`API Documentation: http://localhost:${PORT}/`);
  console.log(`Health Check: http://localhost:${PORT}/health`);
});

module.exports = app;
