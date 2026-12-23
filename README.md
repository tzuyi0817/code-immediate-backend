# code-immediate-backend

This is an api of the code immediate backend, the database uses MonogoDB.

## Features

- RESTful routing
- Models with proper relationships
- Controllers/Models etc with proper separation of concerns
- JWT Authentication
- RESTful errors

## Routes List:

### User

| Method | URI                   | Action                                 |
| ------ | --------------------- | -------------------------------------- |
| `POST` | `api/login`           | `controllers\user-controller@login`    |
| `GET`  | `api/github`          | `auth redirect`                        |
| `GET`  | `api/github/callback` | `controllers\user-controller@github`   |
| `POST` | `api/register`        | `controllers\user-controller@register` |
| `POST` | `api/logout`          | `controllers\user-controller@logout`   |

### Code

| Method   | URI             | Action                                    |
| -------- | --------------- | ----------------------------------------- |
| `GET`    | `api/code`      | `controllers\code-controller@getCodeList` |
| `POST`   | `api/code`      | `controllers\code-controller@postCode`    |
| `GET`    | `api/code/{id}` | `controllers\code-controller@getCode`     |
| `PUT`    | `api/code/{id}` | `controllers\code-controller@updateCode`  |
| `DELETE` | `api/code/{id}` | `controllers\code-controller@deleteCode`  |
