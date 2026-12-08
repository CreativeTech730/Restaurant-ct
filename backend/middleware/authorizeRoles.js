
module.exports = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !req.user.userId) {
      return res.status(401).json({
        success: false,
        message: "Please log in to continue.",
      });
    }

    if (!req.user.membershipId || !req.user.restaurantId) {
      return res.status(403).json({
        success: false,
        message: "Please select a restaurant workspace first.",
      });
    }

    const userRole = String(req.user.role || "")
      .trim()
      .toLowerCase();

    const permittedRoles = allowedRoles.map((role) =>
      String(role).trim().toLowerCase()
    );

    if (!permittedRoles.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this feature.",
      });
    }

    next();
  };
};
