// Se ejecuta antes de cada suite de Jest: fija el entorno de pruebas y un secreto JWT de longitud válida.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET ??= 'secreto-de-pruebas-con-mas-de-treinta-y-dos-caracteres';
