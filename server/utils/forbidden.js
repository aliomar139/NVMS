// The one way to answer "you may not do this".
function forbidden(res, message = 'You do not have permission to perform this action.') {
  return res.status(403).json({ error: message });
}

module.exports = forbidden;
